// `pnpm ingest`: build batch step 1's image (ingest/Dockerfile) and run it
// once against the database in INGEST_DATABASE_URL (Story 1.3a).
//
// Step 1 fetches the register's bulk download and the key figures of every
// company in the industries declared in seed/coverage.json, plus demo
// company C, and writes them as `ingest`. Filed documents are read only with
// `--documents <file>` (Story 2.1b). It is a manual batch run, never in a
// user's request path, and never run in CI.
//
// - INGEST_DATABASE_URL comes from the environment, then .env (written by
//   `pnpm db:roles`). It is handed to the container through the child's
//   environment (`-e NAME` with no value), so the password never appears on
//   a command line.
// - A local host (127.0.0.1, localhost) is rewritten to host.docker.internal,
//   which Docker Desktop provides and `--add-host …:host-gateway` provides
//   on Linux.
// - seed/coverage.json is mounted read-only at /seed.
// - `--companies-only` (Story 1.5a) is passed on to the container: step 1
//   then reads only the bulk download and fills the search fields of the
//   companies already stored.
// - `--documents <file>` (Story 2.1b): the file, a JSON list of orgnrs, is
//   mounted read-only at /run/peerless/documents.json and step 1 runs only
//   the document pass for those orgnrs. Step 1 checks the file's contents.
// - `--reread <file>` (Story 2.3b): the same list, mounted the same way;
//   step 1 re-reads every stored document of those orgnrs that another
//   reader version read.
// - `--reread-all <file>` (Story 2.5d): the same list, mounted the same way;
//   step 1 re-reads every stored document of those orgnrs, whatever reader
//   version read it, under `--reread`'s rules.
// - `--check-list <file>` (Story 5.9, L599): the same list, mounted the same
//   way; step 1 checks only its form (`read_document_list`) and exits 0 or
//   2. The container gets no database URL, no reader version, no cache and
//   no network (`--network none`); the runner needs no INGEST_DATABASE_URL
//   and no clean ingest/ for it, and runs no derive after it. `pnpm
//   seed:full` calls it before `pnpm seed`.
// - The OCR word cache (Story 2.5d): for the three list modes the runner
//   creates `.local/ocr-cache/` (gitignored) and bind-mounts it read-write
//   at /var/cache/peerless-ocr, named to step 1 in PEERLESS_OCR_CACHE (by
//   name, its value in the child's environment, like the others). The
//   image's build context is ingest/, so the cache never enters the image.
//   A plain or `--companies-only` run gets neither the mount nor the
//   variable.
// - The three list modes pass the reader version, the full commit of the last change to
//   ingest/ (`git log -1 --format=%H -- ingest/`), as PEERLESS_READER_COMMIT
//   (by name, like the database URL), and are refused before the image is
//   built when ingest/ has uncommitted changes: the version must name the
//   code that reads.
// - No other argument is accepted.
// - Story 2.5 (spec change log, review pass 1): after the container ends,
//   the runner runs `pnpm derive` (scripts/derive.ts, batch step 2, never
//   from Python) to rebuild every fingerprint from the stored figures it may
//   just have changed: after a plain run (which refreshes the API subtotals
//   derive reads), `--documents`, `--reread` and `--reread-all`, never after
//   `--companies-only` or `--check-list`. It runs also when step 1 exits non-zero, and step
//   1's exit code is kept. A failing derive is named on stderr and makes the
//   runner exit non-zero; its one transaction leaves the old rows standing.
//
// Run: node scripts/run-ingest.ts [--companies-only | --documents <file> | --reread <file> | --reread-all <file> | --check-list <file>]   (from the repository root)
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';

const IMAGE = 'peerless-ingest:local';
const LOCAL_HOSTS: readonly string[] = ['127.0.0.1', 'localhost'];
const CONTAINER_HOST = 'host.docker.internal';
const COMPANIES_ONLY = '--companies-only';
const DOCUMENTS = '--documents';
const REREAD = '--reread';
const REREAD_ALL = '--reread-all';
const LIST_MODES: readonly string[] = [DOCUMENTS, REREAD, REREAD_ALL];
// The list's form only: no run, no database, no derive (Story 5.9, L599).
export const CHECK_LIST = '--check-list';
const LIST_ARGUMENTS: readonly string[] = [...LIST_MODES, CHECK_LIST];
// Where the list file is mounted inside the container.
export const CONTAINER_DOCUMENTS_FILE = '/run/peerless/documents.json';
export const READER_COMMIT_ENV = 'PEERLESS_READER_COMMIT';
// The OCR word cache (Story 2.5d): on the host, relative to the repository
// root, and inside the container.
export const OCR_CACHE_DIR = path.join('.local', 'ocr-cache');
export const CONTAINER_OCR_CACHE = '/var/cache/peerless-ocr';
export const OCR_CACHE_ENV = 'PEERLESS_OCR_CACHE';
const READER_COMMIT = /^[0-9a-f]{40}$/;
const USAGE = `allowed: nothing, ${COMPANIES_ONLY}, ${DOCUMENTS} <file>, ${REREAD} <file>, ${REREAD_ALL} <file>, or ${CHECK_LIST} <file>`;

export type StepArgs = {
  // What the container is given, after the image.
  args: string[];
  // The host file for `--documents`, `--reread`, `--reread-all` or `--check-list`, as given.
  documentsFile?: string;
};

// The step-1 arguments, or an error naming what is not allowed: nothing,
// exactly `--companies-only`, or exactly `--documents <file>`,
// `--reread <file>`, `--reread-all <file>` or `--check-list <file>`.
export function stepArgs(argv: readonly string[]): StepArgs | { error: string } {
  if (argv.length === 0) return { args: [] };
  if (argv.length === 1 && argv[0] === COMPANIES_ONLY) return { args: [COMPANIES_ONLY] };
  const mode = argv[0];
  if (mode !== undefined && LIST_ARGUMENTS.includes(mode)) {
    const file = argv[1];
    if (argv.length !== 2 || file === undefined || file === '' || file.startsWith('-')) {
      return { error: `${mode} takes exactly one file; ${USAGE}` };
    }
    // --mount is a comma-separated list: a comma or quote in the path would
    // change its meaning.
    if (/[,"]/.test(file)) return { error: `${mode}: the file path may not contain a comma or a quote` };
    return { args: [mode, CONTAINER_DOCUMENTS_FILE], documentsFile: file };
  }
  return { error: `unknown argument ${argv.join(' ')}; ${USAGE}` };
}

export function setting(root: string, name: string): string | undefined {
  const value = process.env[name];
  if (value !== undefined && value !== '') return value;
  const file = path.join(root, '.env');
  if (!existsSync(file)) return undefined;
  const fromFile = parseEnv(readFileSync(file, 'utf8'))[name];
  return fromFile === '' ? undefined : fromFile;
}

// The URL as seen from inside the container.
export function containerDatabaseUrl(url: string): string {
  const parsed = new URL(url);
  if (LOCAL_HOSTS.includes(parsed.hostname)) parsed.hostname = CONTAINER_HOST;
  return parsed.toString();
}

// The `docker run` argv. It holds no value of any variable: each is passed
// as `--env NAME`, and docker reads the value from the child's environment.
// `argv` is the command line given to `pnpm ingest`.
export function dockerRunArgs(root: string, withBaseUrl: boolean, argv: readonly string[] = []): string[] {
  const checked = stepArgsOnly(argv);
  if (checked.args[0] === CHECK_LIST && checked.documentsFile !== undefined) {
    // The list only: no network, so no database or register can be reached.
    return [
      'run',
      '--rm',
      '--network',
      'none',
      '--mount',
      `type=bind,source=${path.resolve(root, checked.documentsFile)},target=${CONTAINER_DOCUMENTS_FILE},readonly`,
      IMAGE,
      ...checked.args,
    ];
  }
  const runArgs = [
    'run',
    '--rm',
    '--add-host',
    `${CONTAINER_HOST}:host-gateway`,
    '--env',
    'INGEST_DATABASE_URL',
    '--mount',
    `type=bind,source=${path.join(root, 'seed')},target=/seed,readonly`,
  ];
  if (checked.documentsFile !== undefined) {
    runArgs.push(
      '--mount',
      `type=bind,source=${path.resolve(root, checked.documentsFile)},target=${CONTAINER_DOCUMENTS_FILE},readonly`,
      '--env',
      READER_COMMIT_ENV,
      // The OCR word cache, read-write: step 1 stores the words it reads.
      '--mount',
      `type=bind,source=${path.join(root, OCR_CACHE_DIR)},target=${CONTAINER_OCR_CACHE}`,
      '--env',
      OCR_CACHE_ENV,
    );
  }
  if (withBaseUrl) runArgs.push('--env', 'BRREG_API_BASE_URL');
  return [...runArgs, IMAGE, ...checked.args];
}

// Defence in depth: dockerRunArgs never forwards an argument stepArgs would
// refuse, whoever calls it.
function stepArgsOnly(argv: readonly string[]): StepArgs {
  const checked = stepArgs(argv);
  if ('error' in checked) throw new Error(`ingest: ${checked.error}`);
  return checked;
}

function docker(args: string[], env: NodeJS.ProcessEnv = process.env): number {
  const result = spawnSync('docker', args, { stdio: 'inherit', env });
  if (result.error !== undefined) {
    process.stderr.write(`ingest: could not run docker: ${result.error.message}\n`);
    return 1;
  }
  return result.status ?? 1;
}

// The output of a git command run in `root`, or undefined when it failed.
function git(root: string, args: string[]): string | undefined {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.error !== undefined || result.status !== 0 || typeof result.stdout !== 'string') return undefined;
  return result.stdout;
}

// The reader version for a documents or re-read run (Story 2.3b): the full
// commit of the last change to ingest/. An error when ingest/ has
// uncommitted changes (the version would not name the code that reads), or
// when git fails or gives no full commit.
export function readerCommit(root: string): { commit: string } | { error: string } {
  const status = git(root, ['status', '--porcelain', '--', 'ingest/']);
  if (status === undefined) return { error: 'git status failed, so the reader version cannot be checked' };
  if (status.trim() !== '') {
    return { error: `ingest/ has uncommitted changes; commit them first, so the reader version names the code that reads:\n${status}` };
  }
  const commit = git(root, ['log', '-1', '--format=%H', '--', 'ingest/'])?.trim();
  if (commit === undefined || !READER_COMMIT.test(commit)) {
    return { error: `the last commit to ingest/ is not a full 40-hex commit: ${JSON.stringify(commit)}` };
  }
  return { commit };
}

// `pnpm derive`: the same script, run with the same Node as this runner, so
// no shell or package-manager lookup is involved.
function derive(root: string): number {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'derive.ts')], { cwd: root, stdio: 'inherit' });
  if (result.error !== undefined) {
    process.stderr.write(`ingest: could not run pnpm derive: ${result.error.message}\n`);
    return 1;
  }
  return result.status ?? 1;
}

// The runner's exit code from step 1's and derive's: step 1's when it
// failed, otherwise derive's.
export function combinedExit(step1: number, derived: number): number {
  return step1 !== 0 ? step1 : derived;
}

/**
 * What one runner call ended with: its exit code, and step 1's and derive's own codes, null for a step that did
 * not run. `pnpm seed:full` (Story 5.7) reads them apart, because the runner's code hides a derive failure behind
 * step 1's.
 */
export type IngestOutcome = { readonly exit: number; readonly step1: number | null; readonly derived: number | null };

export function main(root: string, argv: readonly string[] = []): number {
  return runIngest(root, argv).exit;
}

export function runIngest(root: string, argv: readonly string[] = []): IngestOutcome {
  const before = (exit: number): IngestOutcome => ({ exit, step1: null, derived: null });
  const checked = stepArgs(argv);
  if ('error' in checked) {
    process.stderr.write(`ingest: ${checked.error}\n`);
    return before(2);
  }
  let commit: string | undefined;
  if (checked.documentsFile !== undefined) {
    const file = path.resolve(root, checked.documentsFile);
    if (!existsSync(file) || !statSync(file).isFile()) {
      process.stderr.write(`ingest: ${checked.args[0]}: ${checked.documentsFile} is not a file\n`);
      return before(2);
    }
  }
  if (checked.args[0] === CHECK_LIST) {
    // The form check needs no database URL, no reader version and no derive.
    const builtForCheck = docker(['build', '--tag', IMAGE, path.join(root, 'ingest')]);
    if (builtForCheck !== 0) return before(builtForCheck);
    const step1 = docker(dockerRunArgs(root, false, argv));
    return { exit: step1, step1, derived: null };
  }
  if (checked.documentsFile !== undefined) {
    const version = readerCommit(root);
    if ('error' in version) {
      process.stderr.write(`ingest: ${checked.args[0]} refused: ${version.error}\n`);
      return before(2);
    }
    commit = version.commit;
    // A bind mount of a missing directory fails (or Docker creates it as
    // root); it is made here, gitignored under .local/.
    mkdirSync(path.join(root, OCR_CACHE_DIR), { recursive: true });
  }
  const url = setting(root, 'INGEST_DATABASE_URL');
  if (url === undefined) {
    process.stderr.write('ingest: INGEST_DATABASE_URL is not set; run `pnpm db:start` and `pnpm db:roles`.\n');
    return before(1);
  }
  if (new URL(url).password === '') {
    process.stderr.write('ingest: INGEST_DATABASE_URL has no password; run `pnpm db:roles`.\n');
    return before(1);
  }

  const built = docker(['build', '--tag', IMAGE, path.join(root, 'ingest')]);
  if (built !== 0) return before(built);

  const baseUrl = setting(root, 'BRREG_API_BASE_URL');
  const env: NodeJS.ProcessEnv = { ...process.env, INGEST_DATABASE_URL: containerDatabaseUrl(url) };
  if (baseUrl !== undefined) env.BRREG_API_BASE_URL = baseUrl;
  if (commit !== undefined) {
    env[READER_COMMIT_ENV] = commit;
    env[OCR_CACHE_ENV] = CONTAINER_OCR_CACHE;
  }
  const step1 = docker(dockerRunArgs(root, baseUrl !== undefined, argv), env);
  if (checked.args[0] === COMPANIES_ONLY) return { exit: step1, step1, derived: null };
  const derived = derive(root);
  if (derived !== 0) {
    process.stderr.write(
      `ingest: pnpm derive failed (exit ${derived}) after step 1 (exit ${step1}); the fingerprints from before this run stand. Run \`pnpm derive\` again.\n`,
    );
  }
  return { exit: combinedExit(step1, derived), step1, derived };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = main(process.cwd(), process.argv.slice(2));
}
