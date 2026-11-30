// The AI marker (Stories 2.7, 4.4; EXPERIENCE.md "AI marking (✦)"): the
// glyph in slate, `aria-hidden`, at the size of the label it precedes. It
// says nothing to a screen reader: in v1 only the explanation card carries
// ✦, and its source line's visible key "KI-generert" is what is read, once
// for the card (decision 9). Never on a number, never inside a link.

/** The glyph, U+2726, the same in every marker. */
export const AI_GLYPH = '✦';

export function AiMark() {
  return (
    <span aria-hidden="true" className="mr-1 text-slate" data-testid="ai-mark">
      {AI_GLYPH}
    </span>
  );
}
