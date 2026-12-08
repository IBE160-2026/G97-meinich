// Types for test/no-egress.mjs, the no-egress guard (Story 5.7).
export declare const LOADED_FILE: 'loaded.log';
export declare const REFUSED_FILE: 'refused.log';
export declare function isLoopback(host: string | undefined | null): boolean;
export type Refused = { readonly via: string; readonly host: string; readonly port: string | null; readonly pid: number };
export declare function checkLog(
  logDir: string,
  fragments: readonly string[],
): { readonly refused: readonly Refused[]; readonly marked: boolean; readonly loaded: number };
