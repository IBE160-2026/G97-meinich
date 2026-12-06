// The one server logger (Story 1.10; technical note, AD-10, AD-19). Every
// log line in src goes through log(); no other module calls console.
//
// A line is one JSON object: the level, the event and a closed set of
// fields. There is no free-form text and no field that could take an
// address, a header, a path or a query (an orgnr looked up is visitor
// activity). The fields are copied one by one and checked at run time too,
// so a value forced past the types (`as`) is dropped, never written.
import { BUDGET_NAMES, type BudgetName } from './rate-limit/budgets.ts';

export const LOG_LEVELS = ['info', 'warn', 'error'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

export const LOG_EVENTS = [
  'request',
  'search.failed',
  'home.coverageFailed',
  'notFound.coverageFailed',
  'headerSearch.coverageFailed',
  'analysis.subjectFailed',
  'analysis.candidatesFailed',
  'analysis.coverageFailed',
  // Story 2.9: a company listed in the dataset's document figures, in a
  // filing year v1 reads, has no stored document. A warning, not an error:
  // the page renders, with every document figure absent as document_missing.
  'analysis.documentMissing',
  // Story 2.9: the subject read found no register.dataset row, so every
  // company is outside the dataset and no document figure is read.
  'analysis.datasetMissing',
  // Story 4.4: the read of the company's stored explanation failed.
  'analysis.explanationFailed',
  // Story 4.4: a stored explanation is not shown, because the figure test
  // or the phrase test refused it against the default analysis now; the
  // `reason` field says which check, and no field names the company.
  'analysis.explanationWithheld',
  // Story 5.6: the about page's read of the data age or the covered
  // industries failed; the page answers 200 and says the dates could not
  // be read.
  'about.dataAgeFailed',
] as const;

export type LogEvent = (typeof LOG_EVENTS)[number];

const OUTCOMES = ['served', 'refused'] as const;

/**
 * Why a stored explanation is withheld (Story 4.4): the figure test's
 * reasons (`FIGURE_TEST_REASONS`), then the phrase test's
 * (`PHRASE_TEST_REASONS`). Written out here so the logger, which the proxy
 * loads, imports nothing from the explanation modules;
 * test/logger.test.ts holds the list equal to the two.
 */
export const WITHHELD_REASONS = [
  'not_explained',
  'no_analysis',
  'dataset_mismatch',
  'digest_mismatch',
  'filing_year_mismatch',
  'slot_not_in_analysis',
  'slot_ids_mismatch',
  'slot_value_mismatch',
  'unreadable_number',
  'number_outside_slot',
  'number_across_slot',
  'number_word',
  'direction_outside_slot',
  'template_refused',
  'recommending_phrase',
  'required_slot_missing',
  'slot_used_twice',
  'figure_without_name',
  'wrong_figure_name',
  'misspelled_figure_name',
  'direction_word_before_slot',
  'direction_phrase_outside_slot',
  'value_after_direction',
  'value_between_commas',
  'compares_with_boundary',
  'on_the_boundary',
  'placement_without_verb',
  'placement_without_count',
  'rank_not_after_its_gap',
  'rank_among_companies',
  'rank_word_outside_slot',
  'absence_claim',
  'causal_phrase',
  'sum_phrase',
  'other_years',
  'immediate_word',
  'note_paraphrase',
  'meta_text',
  'english_text',
  'literal_better',
] as const;

export type WithheldReasonField = (typeof WITHHELD_REASONS)[number];

/** An error's class and, when it has one, its Postgres SQLSTATE: made only by failureKind. */
export type FailureKind = string & { readonly __brand: 'FailureKind' };

export interface LogFields {
  readonly budget?: BudgetName;
  readonly outcome?: (typeof OUTCOMES)[number];
  readonly status?: number;
  readonly failure?: FailureKind;
  readonly reason?: WithheldReasonField;
}

/** Whether `value` is one of `list`, for a value that may have been forced past the types. */
const isOneOf = (list: readonly string[], value: unknown): boolean => typeof value === 'string' && list.includes(value);
const FAILURE = /^[A-Za-z]{1,64}(?: [0-9A-Z]{5})?$/;

/**
 * The error's class name, and its SQLSTATE when its `code` is one: never its
 * message, which can carry the query, an address or a parameter.
 */
export function failureKind(error: unknown): FailureKind {
  const name = error instanceof Error ? error.constructor.name : typeof error;
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  const kind = typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? `${name} ${code}` : name;
  return (FAILURE.test(kind) ? kind : 'unknown') as FailureKind;
}

/** The line log() writes, or null for a level or event it does not know. */
export function logLine(level: LogLevel, event: LogEvent, fields: LogFields = {}): string | null {
  if (!isOneOf(LOG_LEVELS, level) || !isOneOf(LOG_EVENTS, event)) return null;
  const record: Record<string, string | number> = { level, event };
  if (isOneOf(BUDGET_NAMES, fields.budget)) record.budget = fields.budget as BudgetName;
  if (isOneOf(OUTCOMES, fields.outcome)) record.outcome = fields.outcome as string;
  if (Number.isInteger(fields.status) && (fields.status as number) >= 100 && (fields.status as number) <= 599) {
    record.status = fields.status as number;
  }
  if (typeof fields.failure === 'string' && FAILURE.test(fields.failure)) record.failure = fields.failure;
  if (isOneOf(WITHHELD_REASONS, fields.reason)) record.reason = fields.reason as string;
  return JSON.stringify(record);
}

/** Writes one structured line: errors to stderr, the rest to stdout. */
export function log(level: LogLevel, event: LogEvent, fields: LogFields = {}): void {
  const line = logLine(level, event, fields);
  if (line === null) return;
  if (level === 'error') console.error(line);
  else console.log(line);
}
