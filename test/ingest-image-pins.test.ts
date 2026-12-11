// The step-1 image is reproducible (Story 5.9, deferred-work L73): both base
// images are pinned by digest, and apt reads one fixed snapshot of the Debian
// archive instead of the live mirror, where a point or security release would
// replace the pinned Tesseract version or a library under it. The identity of
// the packages with the measured image is shown by `dpkg-query -W` and
// `tesseract --version` in Story 5.9's Implementation Notes and by CI's
// ocr-image-check; this test holds the Dockerfile to the pins.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const dockerfile = readFileSync(path.join(root, 'ingest/Dockerfile'), 'utf8');

// The instruction lines, comments left out (a heredoc body has no comments).
const lines = dockerfile.split(/\r?\n/).filter((line) => !line.trim().startsWith('#'));

const SNAPSHOT_URI = /^URIs:\s+https?:\/\/snapshot\.debian\.org\/archive\/(debian|debian-security)\/(\d{8}T\d{6}Z)$/;

// The deb822 stanzas apt reads: the heredoc copied to debian.sources.
function sourcesStanzas(): string[][] {
  const start = lines.findIndex((line) => /^COPY <<EOF \/etc\/apt\/sources\.list\.d\/debian\.sources$/.test(line));
  const end = lines.findIndex((line, index) => index > start && line === 'EOF');
  if (start < 0 || end < 0) return [];
  const stanzas: string[][] = [];
  let stanza: string[] = [];
  for (const line of [...lines.slice(start + 1, end), '']) {
    if (line.trim() !== '') stanza.push(line.trim());
    else if (stanza.length > 0) {
      stanzas.push(stanza);
      stanza = [];
    }
  }
  return stanzas;
}

describe('the step-1 image', () => {
  it('the Dockerfile reads apt from one snapshot and pins its bases by digest', () => {
    const froms = lines.filter((line) => /^FROM\s/.test(line));
    expect(froms).toEqual([
      expect.stringMatching(/^FROM ghcr\.io\/astral-sh\/uv:0\.12\.10@sha256:[0-9a-f]{64} AS uv$/),
      expect.stringMatching(/^FROM python:3\.14\.7-slim-trixie@sha256:[0-9a-f]{64}$/),
    ]);

    const stanzas = sourcesStanzas();
    expect(stanzas).toHaveLength(2);
    const uris = stanzas.map((stanza) => stanza.filter((line) => line.startsWith('URIs:')));
    expect(uris.map((u) => u.length)).toEqual([1, 1]);
    const matches = uris.map(([uri]) => SNAPSHOT_URI.exec(uri ?? ''));
    expect(matches.map((match) => match?.[1])).toEqual(['debian', 'debian-security']);
    // The one timestamp whose package set was compared with the image before
    // it (Story 5.9, Implementation Notes, area A): a new timestamp needs a new
    // `dpkg-query -W` and `tesseract --version` comparison, and this line with it.
    expect(matches.map((match) => match?.[2])).toEqual(['20261019T180000Z', '20261019T180000Z']);
    for (const stanza of stanzas) expect(stanza).toContain('Check-Valid-Until: no');

    // The sources are in place before apt first reads them, and no
    // instruction names the live mirror.
    const sourcesAt = lines.findIndex((line) => line.startsWith('COPY <<EOF /etc/apt/sources.list.d/debian.sources'));
    const updateAt = lines.findIndex((line) => /apt-get update/.test(line));
    expect(sourcesAt).toBeGreaterThanOrEqual(0);
    expect(updateAt).toBeGreaterThan(sourcesAt);
    expect(lines.filter((line) => /deb\.debian\.org|security\.debian\.org/.test(line))).toEqual([]);
  });
});
