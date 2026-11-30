// The ids of a drill-down's parts (Story 3.7), from the drill-down's id. A
// plain module, so a server component can name a trigger too (Story 4.4:
// a number in the explanation links to the hero's and "Største
// kapitalgap"'s trigger); provenance.tsx, a client module, re-exports them.
export const triggerId = (id: string) => `${id}-trigger`;
export const bodyId = (id: string) => `${id}-body`;
export const headingId = (id: string) => `${id}-heading`;
