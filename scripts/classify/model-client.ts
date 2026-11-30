// The one module that names the model key or imports the SDK (Story 2.6;
// AD-19; test/classify/key-boundary.test.ts). The key comes from the
// environment, then .env, and is never logged.
//
// Story 4.1: generic over what a request carries. Each step passes its own
// `params` function (classify's and explain's request.ts), so pnpm explain
// reaches the model through this file too. A failed outcome carries the
// usage of a response that was billed (a message that stopped on
// `max_tokens` or `refusal`, or has no text block), so the run's token
// counts include it (deferred-work entry from the review of PR #54).
//
// Story 4.3b: a batch the API does not know (404) or has deleted (410), or
// an ended batch with no results left, is a typed BatchUnavailable, so the
// run records it lost and goes on (R16).
import Anthropic from '@anthropic-ai/sdk';
import { setting } from '../run-ingest.ts';

export type BatchRequest<I = unknown> = { readonly orgnr: string; readonly input: I };

/** The tokens a response was billed for. */
export type Usage = { readonly inputTokens: number; readonly outputTokens: number };

/** One company's result, reduced to what step 2 stores. */
export type BatchResult = {
  readonly orgnr: string;
  readonly outcome:
    | { readonly kind: 'text'; readonly text: string; readonly inputTokens: number; readonly outputTokens: number }
    /** `usage` is null when no message came back (errored, expired, canceled): nothing was billed. */
    | { readonly kind: 'failed'; readonly reason: string; readonly usage: Usage | null };
};

export interface ModelClient<I = unknown> {
  /** Submits the batch and returns its id. */
  submit(requests: readonly BatchRequest<I>[]): Promise<string>;
  /** Whether the batch has ended. */
  ended(batchId: string): Promise<boolean>;
  results(batchId: string): AsyncIterable<BatchResult>;
}

/** The body of one request in a batch, as a step's request.ts builds it. */
export type RequestParams = Anthropic.Messages.MessageCreateParamsNonStreaming;

export class NoModelKey extends Error {}

/** Why the API cannot give a batch's results: it does not know the batch, or no longer holds its results (R16). */
export type BatchUnavailableReason = 'not_found' | 'gone' | 'results_gone';

/** The API does not know a batch, or no longer holds its results (Story 4.3b, R16). The id names no company. */
export class BatchUnavailable extends Error {
  readonly batchId: string;
  readonly reason: BatchUnavailableReason;
  constructor(batchId: string, reason: BatchUnavailableReason) {
    super(`batch ${batchId} is unavailable: ${reason}`);
    this.batchId = batchId;
    this.reason = reason;
  }
}

/** The SDK's error for an unknown (404) or deleted (410) batch, as a BatchUnavailable; null for any other error. */
export function toBatchUnavailable(batchId: string, error: unknown): BatchUnavailable | null {
  if (error instanceof Anthropic.NotFoundError) return new BatchUnavailable(batchId, 'not_found');
  if (error instanceof Anthropic.APIError && error.status === 410) return new BatchUnavailable(batchId, 'gone');
  return null;
}

/** Runs `call`, giving an unknown or deleted batch as a BatchUnavailable and rethrowing any other error. */
async function available<T>(batchId: string, call: () => PromiseLike<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    throw toBatchUnavailable(batchId, error) ?? error;
  }
}

/** One entry of a batch's results, reduced. Anything but a finished text is failed, with its reason and its usage. */
export function toBatchResult(entry: Anthropic.Messages.MessageBatchIndividualResponse): BatchResult {
  const orgnr = entry.custom_id;
  if (entry.result.type !== 'succeeded') {
    return { orgnr, outcome: { kind: 'failed', reason: `batch_${entry.result.type}`, usage: null } };
  }
  const { message } = entry.result;
  const usage: Usage = { inputTokens: message.usage.input_tokens, outputTokens: message.usage.output_tokens };
  if (message.stop_reason !== 'end_turn') {
    return { orgnr, outcome: { kind: 'failed', reason: `stop_${message.stop_reason ?? 'none'}`, usage } };
  }
  const block = message.content.find((part) => part.type === 'text');
  if (block === undefined) return { orgnr, outcome: { kind: 'failed', reason: 'no_text_block', usage } };
  return { orgnr, outcome: { kind: 'text', text: block.text, ...usage } };
}

/**
 * The part of the SDK's `client.messages.batches` the client uses: the real one in `createModelClient`, a stub in
 * the tests (Story 4.3b, review fix R1).
 */
export type BatchesApi = {
  create(body: { requests: { custom_id: string; params: RequestParams }[] }): PromiseLike<{ readonly id: string }>;
  retrieve(batchId: string): PromiseLike<{ readonly processing_status: string; readonly results_url: string | null }>;
  results(batchId: string): PromiseLike<AsyncIterable<Anthropic.Messages.MessageBatchIndividualResponse>>;
};

/** The model client over a batches API: an unknown, deleted or emptied batch is a BatchUnavailable, also mid-stream. */
export function batchClient<I>(batches: BatchesApi, params: (input: I) => RequestParams): ModelClient<I> {
  return {
    async submit(requests) {
      const batch = await batches.create({
        requests: requests.map(({ orgnr, input }) => ({ custom_id: orgnr, params: params(input) })),
      });
      return batch.id;
    },
    async ended(batchId) {
      const batch = await available(batchId, () => batches.retrieve(batchId));
      return batch.processing_status === 'ended';
    },
    async *results(batchId) {
      // An ended batch whose results the API no longer holds has no results_url (results stay 29 days).
      const batch = await available(batchId, () => batches.retrieve(batchId));
      if (batch.processing_status === 'ended' && batch.results_url === null) throw new BatchUnavailable(batchId, 'results_gone');
      const stream = await available(batchId, () => batches.results(batchId));
      const entries = stream[Symbol.asyncIterator]();
      for (;;) {
        const next = await available(batchId, () => entries.next());
        if (next.done === true) return;
        yield toBatchResult(next.value);
      }
    },
  };
}

/** The real client. Throws NoModelKey when the key is unset or empty. */
export function createModelClient<I>(root: string, params: (input: I) => RequestParams): ModelClient<I> {
  const apiKey = setting(root, 'ANTHROPIC_API_KEY');
  if (apiKey === undefined || apiKey === '') {
    throw new NoModelKey('ANTHROPIC_API_KEY is not set; a real run needs it, --plan does not');
  }
  return batchClient(new Anthropic({ apiKey }).messages.batches, params);
}
