// Number words the figure test refuses outside a slot (Story 4.2, decision
// 4; Meinich, 2026-11-27). A number written as a word is a number the digit
// reader does not see: «tre ganger medianen» states a figure the engine
// never computed. One list, matched by the figure test only as whole words
// and without case («Tre» at a sentence start is refused; «tredje»,
// «totalkapitalrentabilitet» and «fjerdedel» are not, since no listed word
// stands in them as a word of its own).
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
];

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
