// "Slik fungerer Peerless" (FR-72, FR-65; Story 1.6b, 5.4, 5.6). The page
// reads, at request time and as `reader`, the data age and the covered
// industries, and renders AboutBody with them. A failed read never takes the
// page down: it is logged as about.dataAgeFailed, with the error's class and
// SQLSTATE only, and the page answers 200 with the data-age section and the
// coverage sentence saying the figures could not be read, as the header
// search does without its coverage (header-search-slot.tsx).
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { AboutBody, type CoverageState, type DataAgeState } from '@/components/about-body';
import { failureKind, log } from '@/logger';
import { t } from '@/messages';
import { loadDataAge } from '@/server/about';
import { coveredIndustries } from '@/server/search';

export const metadata: Metadata = {
  title: t('about.pageTitle'),
};

async function read(): Promise<{ dataAge: DataAgeState; coverage: CoverageState }> {
  try {
    const [dataAge, industries] = await Promise.all([loadDataAge(), coveredIndustries()]);
    return { dataAge: { kind: 'read', ...dataAge }, coverage: { kind: 'read', industries } };
  } catch (error) {
    log('error', 'about.dataAgeFailed', { failure: failureKind(error) });
    return { dataAge: { kind: 'failed' }, coverage: { kind: 'failed' } };
  }
}

export default async function AboutPage() {
  await connection();
  const { dataAge, coverage } = await read();
  return <AboutBody dataAge={dataAge} coverage={coverage} />;
}
