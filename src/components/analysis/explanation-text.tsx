'use client';
// The explanation's text, clamped to two lines, and "Les mer", which
// expands it in place (Story 4.4; EXPERIENCE.md "Explanation card";
// UX-DR14): a button with `aria-expanded` and `aria-controls`, which reads
// "Vis mindre" while the text is open and collapses it again. The text and
// its links arrive server-rendered as children; this module formats nothing
// and knows no figure.
//
// Decision 12 (WCAG 2.4.3, 2.4.7): focus moving into the text expands it,
// before the focused link is painted, so a link below the clamp is never
// focused while hidden and its focus ring is never clipped. Which links lie
// below the clamp depends on the width; expanding needs no measuring, and
// the focus order stays the text's order. The open state lives only here.
import { useId, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

export function ExplanationText({
  more,
  less,
  children,
}: {
  /** "Les mer": the button's label while the text is clamped. */
  readonly more: string;
  /** "Vis mindre": its label while the text is open. */
  readonly less: string;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const text = useRef<HTMLParagraphElement>(null);
  const onFocus = (event: FocusEvent<HTMLParagraphElement>) => {
    if (open) return;
    // Synchronously, so the clamp is gone before the focused link is painted.
    flushSync(() => setOpen(true));
    // The clamp's overflow may have scrolled the text to show the link: put it back, and show the link in the page.
    if (text.current !== null) text.current.scrollTop = 0;
    event.target.scrollIntoView({ block: 'nearest' });
  };
  return (
    <>
      {/* pre-line: the stored text's paragraph breaks are kept; every other run of spaces reads as one. */}
      <p ref={text} id={id} className={`m-0 mt-2 whitespace-pre-line ${open ? '' : 'line-clamp-2'}`} onFocus={onFocus} data-testid="explanation-text">
        {children}
      </p>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="mt-1 inline-flex min-h-6 min-w-6 items-center text-[13px] text-link underline underline-offset-2"
        data-testid="explanation-more"
      >
        {open ? less : more}
      </button>
    </>
  );
}
