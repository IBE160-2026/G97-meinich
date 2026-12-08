// Where "Slik fungerer Peerless" is linked to from elsewhere, and its
// sections in order (Story 5.6). The paragraph on the figures read from the
// filed documents (Story 5.4) is what the "Ikke i demodataene" popover links
// to; "Kilder og lisens" is what the footer's source line links to.
import type { MessageId } from '@/messages';

export const ABOUT_PATH = '/slik-fungerer-peerless';

export const DOCUMENTS_PARAGRAPH_ID = 'arsregnskap';
export const DOCUMENTS_PARAGRAPH_HREF = `${ABOUT_PATH}#${DOCUMENTS_PARAGRAPH_ID}`;

export const SOURCES_ID = 'kilder';
export const SOURCES_HREF = `${ABOUT_PATH}#${SOURCES_ID}`;

export type AboutSectionId = 'utvalg' | 'ki' | 'maling' | 'begrensninger' | typeof SOURCES_ID | 'dataalder';

/**
 * The page's sections in order: one list drives both the table of contents
 * and the sections, so every entry is a link to an h2 with its id.
 */
export const ABOUT_SECTIONS: readonly { readonly id: AboutSectionId; readonly title: MessageId }[] = [
  { id: 'utvalg', title: 'about.funnel.title' },
  { id: 'ki', title: 'about.ai.title' },
  { id: 'maling', title: 'about.measure.title' },
  { id: 'begrensninger', title: 'about.limits.title' },
  { id: SOURCES_ID, title: 'about.sources.title' },
  { id: 'dataalder', title: 'about.age.title' },
];
