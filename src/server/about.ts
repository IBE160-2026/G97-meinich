import 'server-only';
// The data age on "Slik fungerer Peerless" (Story 5.6; FR-72, AD-18): when
// the loaded register filings and filed documents were read, and which
// dataset is loaded. Read as `reader` through readerSql(), in one
// statement. A failed read throws; the page logs it and says so.
import type { DatasetTag } from '../analysis/explanation-card.ts';
import { readerSql, type ReaderSql } from './db.ts';

export interface ReadRange {
  readonly from: Date;
  readonly to: Date;
}

export interface DataAge {
  /** min and max of register.filing.read_at; null when no filing is loaded. */
  readonly filings: ReadRange | null;
  /** min and max of register.document.read_at; null when no document is loaded. */
  readonly documents: ReadRange | null;
  /** register.dataset.dataset; null when no dataset is loaded. */
  readonly dataset: DatasetTag | null;
}

interface DataAgeRow {
  filings_from: Date | null;
  filings_to: Date | null;
  documents_from: Date | null;
  documents_to: Date | null;
  dataset: string | null;
}

export const DATA_AGE_SQL = `
select (select min(f.read_at) from register.filing f) as filings_from,
       (select max(f.read_at) from register.filing f) as filings_to,
       (select min(d.read_at) from register.document d) as documents_from,
       (select max(d.read_at) from register.document d) as documents_to,
       (select s.dataset from register.dataset s) as dataset`;

function range(from: Date | null, to: Date | null, column: string): ReadRange | null {
  if (from === null && to === null) return null;
  if (!(from instanceof Date) || !(to instanceof Date)) throw new TypeError(`${column}: one end of the range is missing`);
  return { from, to };
}

function datasetTag(value: string | null): DatasetTag | null {
  if (value === null) return null;
  if (value !== 'demo' && value !== 'full') throw new TypeError('dataset.dataset: not a dataset tag');
  return value;
}

/** The loaded data's read dates and dataset tag. Throws when the read fails or a value is not what the tables allow. */
export async function loadDataAge(sql: ReaderSql = readerSql()): Promise<DataAge> {
  const [row] = await sql.unsafe<DataAgeRow[]>(DATA_AGE_SQL);
  if (row === undefined) throw new RangeError('the data-age read returned no row');
  return {
    filings: range(row.filings_from, row.filings_to, 'filing.read_at'),
    documents: range(row.documents_from, row.documents_to, 'document.read_at'),
    dataset: datasetTag(row.dataset),
  };
}
