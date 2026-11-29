// Number words the figure test refuses outside a slot (Story 4.2, decision
// 4; Meinich, 2026-11-27). A number written as a word is a number the digit
// reader does not see: «tre ganger medianen» states a figure the engine
// never computed. One list, matched by the figure test only as whole words
// and without case («Tre» at a sentence start is refused; «tredje» and
// «totalkapitalrentabilitet» are not, since no listed word stands in them as
// a word of its own). Decision 13 (Meinich, 2026-11-28): a word made wholly
// of listed words is refused too («tjuetre», «tohundre»), and so are a few
// inflections and fractions; «beste fjerdedel» passes only as that exact
// phrase (`ALLOWED_PHRASES`).
//
// Every entry is a Norwegian (bokmål) word that, in a text about a
// company's figures, means a number or an arithmetic relation. A word that can also mean something else is left
// out, with the reason below, because refusing it would withhold valid text
// for no figure: the review of stored explanations (Story 5.5) is where a
// missed phrase is added.

/** The refused number words, lower case. */
export const NUMBER_WORDS: readonly string[] = [
  // 2–10.
  'to',
  'tre',
  'fire',
  'fem',
  'seks',
  'sju',
  'syv',
  'åtte',
  'ni',
  'ti',
  // 11–19.
  'elleve',
  'tolv',
  'tretten',
  'fjorten',
  'femten',
  'seksten',
  'sytten',
  'atten',
  'nitten',
  // Tens.
  'tjue',
  'tretti',
  'førti',
  'femti',
  'seksti',
  'sytti',
  'åtti',
  'nitti',
  // Magnitudes.
  'hundre',
  'tusen',
  'million',
  'millioner',
  'milliard',
  'milliarder',
  // Ratios and signs: «dobbelt så høy», «halvparten av medianen», «minus», «pluss».
  'dobbelt',
  'halvparten',
  'minus',
  'pluss',
  // Inflections and fractions (decision 13, Meinich 2026-11-28): «doblet», «dobbelte», «halvert» state a ratio
  // as surely as «dobbelt»; «tredjedel» and «fjerdedel» are fractions («en fjerdedel av selskapene»).
  // «beste fjerdedel», the page's own phrase, is let through as that exact phrase only (ALLOWED_PHRASES).
  'doblet',
  'dobbelte',
  'halvert',
  'tredjedel',
  'fjerdedel',
  // Story 4.3a, decision 7 (Meinich, 2026-11-28; PR #93's review): more ratios, fractions and amounts.
  // «dobbel» («en dobbel margin»), «tredel» and «tredeler» (the short form of «tredjedel»), the plurals
  // «tredjedeler» and «fjerdedeler», «dusin» (twelve), «kvart» (a quarter: «et kvart prosentpoeng»), and
  // «hundrevis» and «tusenvis» (amounts stated as a number). «trefjerdedeler» follows from the compound rule.
  'dobbel',
  'tredel',
  'tredeler',
  'tredjedeler',
  'fjerdedeler',
  'dusin',
  'kvart',
  'hundrevis',
  'tusenvis',
  // Review R18 (Story 4.3a): inflections that passed. The genitives «tredjedels» and «fjerdedels» («en
  // fjerdedels margin»), «halvdelen» (half of), «trippel» (three times) and the definite «dusinet».
  'tredjedels',
  'fjerdedels',
  'halvdelen',
  'trippel',
  'dusinet',
];

/**
 * Closed suffixes that make a number word into another word stating the
 * number (Story 4.3a, decision 7): «toårig», «fireårige», «tredobbelt»,
 * «tidel», «tideler», «tifold», «tifoldig». A word is refused when it is a
 * number word (listed or a compound) followed by exactly one of these. The
 * list is closed: a suffix outside it («todelt») is not read.
 */
export const NUMBER_SUFFIXES: readonly string[] = ['årig', 'årige', 'dobbel', 'dobbelt', 'del', 'deler', 'fold', 'foldig'];

/**
 * Phrases that hold a listed word and are no number: removed before the
 * words are read, and only as the exact phrase («beste fjerdedel» passes,
 * «en fjerdedel av selskapene» does not) (decision 13).
 */
export const ALLOWED_PHRASES: readonly string[] = ['beste fjerdedel'];

const WORDS: ReadonlySet<string> = new Set(NUMBER_WORDS);

/**
 * Whether `word` (lower case) is a number word: listed, made wholly of
 * listed words, as Norwegian writes compound numbers in one word
 * («tjuetre», «tohundre», «trettifem»; decision 13), or such a word followed
 * by one of `NUMBER_SUFFIXES` («toårig»; Story 4.3a, decision 7).
 */
export function isNumberWord(word: string): boolean {
  if (isListedOrCompound(word)) return true;
  return NUMBER_SUFFIXES.some(
    (suffix) => word.length > suffix.length && word.endsWith(suffix) && isListedOrCompound(word.slice(0, -suffix.length)),
  );
}

/** Whether `word` is listed or made wholly of listed words (at least two of them). */
function isListedOrCompound(word: string): boolean {
  if (WORDS.has(word)) return true;
  // Splits of word[0, end) into listed words, at least two of them for a compound.
  const parts: number[] = Array.from({ length: word.length + 1 }, () => -1);
  parts[0] = 0;
  for (let end = 1; end <= word.length; end += 1) {
    for (let start = 0; start < end; start += 1) {
      const before = parts[start] ?? -1;
      if (before >= 0 && WORDS.has(word.slice(start, end))) parts[end] = Math.max(parts[end] ?? -1, before + 1);
    }
  }
  return (parts[word.length] ?? -1) >= 2;
}

/**
 * The number words in a stretch of text: each whole word, without case and
 * in NFC, that `isNumberWord` refuses, after the allowed phrases are taken
 * out.
 */
export function numberWordsIn(text: string): string[] {
  let rest = text.normalize('NFC').toLocaleLowerCase('nb');
  for (const phrase of ALLOWED_PHRASES) {
    const words = phrase.split(' ').join(String.raw`\s+`);
    rest = rest.replace(new RegExp(String.raw`(?<!\p{L})` + words + String.raw`(?!\p{L})`, 'gu'), ' ');
  }
  return rest.split(/[^\p{L}]+/u).filter((word) => word !== '' && isNumberWord(word));
}

/**
 * Words deliberately not in NUMBER_WORDS, each with why. They are listed so
 * a later edit sees the decision rather than adding them back by reflex.
 */
export const NOT_NUMBER_WORDS: Readonly<Record<string, string>> = {
  en: 'the indefinite article («en bedrift»), far more often than the number one',
  ett: 'the neuter article («ett selskap»), as often as the number one',
  én: 'stressed article; the same ambiguity as «en», and often written without the accent',
  null: 'also «null» as in nothing there; a zero the engine computed is written as a digit in its slot',
  halv: 'part of phrases with no figure («en halv sannhet»); «halvparten» is listed',
  første: 'an ordinal for order («første gang»), not a figure; rank words come from the engine’s slots',
  andre: 'means «other» far more often than «second» («andre driftskostnader»)',
  tredje: 'an ordinal; the engine’s rank slot writes «tredje største», which must pass',
  prosent: 'a unit, not a number: «driftsmarginen i prosent» states no figure',
  prosentpoeng: 'a unit, not a number, as «prosent»',
};
