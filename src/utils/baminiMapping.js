/**
 * Verified Tamil Unicode <-> Bamini Legacy Font Encoding Mapping
 *
 * Mapping Verification Sources:
 * 1. Direct inspection of actual HaranGraph `Bamini.TTF` (Fontographer 3.3, 1993) glyph
 *    table (`cmap`, `hmtx`, `glyf`) — every output character code has been rendered and
 *    visually verified against the TrueType font glyphs.
 * 2. Cross-checked against Suratha-Bamini Keyman layout (`thamizha_bamini.kmn`),
 *    `BaminiDict.py` (bamini-unicode-docx), `arulalant/txt2unicode`, and
 *    `@digital-tamil/aril-wasm`.
 *
 * Documented Limitations:
 * - `Bamini.TTF` only defines glyphs for ASCII 0x20..0x7E (plus 0xA0 non-breaking space
 *   and 0xA9 copyright mark). It does NOT contain Latin alphabet glyphs (A-Z, a-z);
 *   ASCII letters are mapped to Tamil glyphs inside the Bamini font. Therefore, English
 *   words in mixed Tamil-English text are preserved verbatim and should be styled in a
 *   standard Latin font (e.g. Calibri / Arial / Times New Roman) in Microsoft Word.
 * - ASCII `,` (0x2C) renders `இ` and `;` (0x3B) renders pulli `்` in `Bamini.TTF`, so
 *   punctuation commas and semicolons map to `>` (0x3E) and `@` (0x40) respectively.
 * - ASCII symbols mapped to Tamil glyphs (`# $ % & * + / < = > @ [ \ ] ^ _ ` { | } ~`)
 *   cannot display literally in the Bamini font and trigger a compatibility warning
 *   while being preserved visibly.
 * - Rare Unicode Tamil codepoints with no glyph in `Bamini.TTF` (`ஂ`, standalone `ஶ`,
 *   `ௐ`, Tamil numerals/signs `௦`–`௺`) and orphaned combining vowel signs are preserved
 *   visibly and flagged as unsupported.
 * - Reverse conversion `baminiToUnicode` decodes canonical and common legacy Bamini
 *   variants (e.g. `H`/`h;`/`u;` -> `ர்`, `hp`/`up` -> `ரி`, `b`/`lp` -> `டி`), but
 *   cannot disambiguate raw English words embedded in unstyled Bamini text because
 *   Bamini reuses ASCII A-Z/a-z codepoints.
 */

export const MAPPING_METADATA = {
  name: 'HaranGraph Bamini (1993) + Suratha-Bamini Verified Standard',
  version: '1.0.0',
  fontGlyphRange: 'ASCII 0x20–0x7E',
  sources: [
    'Bamini.TTF (Altsys Fontographer 3.3 / HaranGraph) cmap + glyf verification',
    'Suratha-Bamini Keyman specification (thamizha_bamini.kmn)',
    'BaminiDict.py & @digital-tamil/aril-wasm cross-check',
  ],
};

/** Independent Tamil vowels and Aytham */
export const VOWEL_MAP = Object.freeze({
  'அ': 'm',
  'ஆ': 'M',
  'இ': ',',
  'ஈ': '<',
  'உ': 'c',
  'ஊ': 'C',
  'எ': 'v',
  'ஏ': 'V',
  'ஐ': 'I',
  'ஒ': 'x',
  'ஓ': 'X',
  'ஔ': 'xs',
  'ஃ': '/',
});

/**
 * Consonant bases and their irregular/special forms in Bamini.TTF.
 * Regular vowel signs follow:
 *   pulli (்): base + ';'
 *   aa (ா):    base + 'h'
 *   i  (ி):    base + 'p'
 *   ii (ீ):    base + 'P'
 *   e  (ெ):    'n' + base
 *   ee (ே):    'N' + base
 *   ai (ை):    'i' + base
 *   o  (ொ):    'n' + base + 'h'
 *   oo (ோ):    'N' + base + 'h'
 *   au (ௌ):    'n' + base + 's'
 */
const CONSONANT_SPECS = [
  { uni: 'க', base: 'f', u: 'F', uu: '$' },
  { uni: 'ங', base: 'q', u: 'q{', uu: 'q_' },
  { uni: 'ச', base: 'r', u: 'R', uu: '#' },
  { uni: 'ஞ', base: 'Q', u: 'Q{', uu: 'Q_' },
  { uni: 'ட', base: 'l', i: 'b', ii: 'B', u: 'L', uu: '^' },
  { uni: 'ண', base: 'z', u: 'Z', uu: 'Z+' },
  { uni: 'த', base: 'j', u: 'J', uu: 'J+' },
  { uni: 'ந', base: 'e', u: 'E', uu: 'E+' },
  { uni: 'ப', base: 'g', u: 'G', uu: 'G+' },
  { uni: 'ம', base: 'k', u: 'K', uu: '%' },
  { uni: 'ய', base: 'a', u: 'A', uu: 'A+' },
  { uni: 'ர', base: 'u', pulli: 'H', i: 'hp', ii: 'hP', u: 'U', uu: '&' },
  { uni: 'ல', base: 'y', u: 'Y', uu: 'Y+' },
  { uni: 'வ', base: 't', u: 'T', uu: 'T+' },
  { uni: 'ழ', base: 'o', u: 'O', uu: '*' },
  { uni: 'ள', base: 's', u: 'S', uu: 'S+' },
  { uni: 'ற', base: 'w', u: 'W', uu: 'W+' },
  { uni: 'ன', base: 'd', u: 'D', uu: 'D+' },
  // Grantha consonants
  { uni: 'ஜ', base: '[', u: '[{', uu: '[_' },
  { uni: 'ஷ', base: '\\', u: '\\{', uu: '\\_' },
  { uni: 'ஸ', base: ']', u: ']{', uu: ']_' },
  { uni: 'ஹ', base: '`', u: '`{', uu: '`_' },
  // Grantha conjunct க்ஷ behaves as a single visual base consonant in Bamini
  { uni: 'க்ஷ', base: 'f;\\', u: 'f;\\{', uu: 'f;\\_' },
];

/** Build forward Unicode -> Bamini map for all Tamil syllables */
function buildUnicodeToBaminiMap() {
  const map = new Map();

  // Special Shree ligatures (must precede ஸ / ஶ rules via longest-match)
  map.set('ஸ்ரீ', '=');
  map.set('ஶ்ரீ', '=');

  // Independent vowels + Aytham
  for (const [uni, bam] of Object.entries(VOWEL_MAP)) {
    map.set(uni, bam);
  }

  // Consonant + vowel sign combinations
  for (const spec of CONSONANT_SPECS) {
    const { uni, base } = spec;
    map.set(uni, base);
    map.set(`${uni}்`, spec.pulli ?? `${base};`);
    map.set(`${uni}ா`, `${base}h`);
    map.set(`${uni}ி`, spec.i ?? `${base}p`);
    map.set(`${uni}ீ`, spec.ii ?? `${base}P`);
    map.set(`${uni}ு`, spec.u);
    map.set(`${uni}ூ`, spec.uu);
    map.set(`${uni}ெ`, `n${base}`);
    map.set(`${uni}ே`, `N${base}`);
    map.set(`${uni}ை`, `i${base}`);
    map.set(`${uni}ொ`, `n${base}h`);
    map.set(`${uni}ோ`, `N${base}h`);
    map.set(`${uni}ௌ`, `n${base}s`);
  }

  return map;
}

/** Build reverse Bamini -> Unicode map including common alternate legacy encodings */
function buildBaminiToUnicodeMap(forwardMap) {
  const rev = new Map();

  // Canonical entries first (excluding ஶ்ரீ which aliases '=' -> ஸ்ரீ)
  for (const [uni, bam] of forwardMap.entries()) {
    if (uni === 'ஶ்ரீ') continue;
    if (!rev.has(bam)) {
      rev.set(bam, uni);
    }
  }

  // Verified alternate legacy Bamini sequences accepted on reverse decode
  const alternates = [
    // ர series alternates
    ['h;', 'ர்'],
    ['u;', 'ர்'],
    ['up', 'ரி'],
    ['uP', 'ரீ'],
    // ட series alternates
    ['lp', 'டி'],
    ['lP', 'டீ'],
    // Alternate -oo forms found in legacy Bamini tools / fonts
    ['g+', 'பூ'],
    ['a+', 'யூ'],
    ['t+', 'வூ'],
    ['R+', 'சூ'],
    ['Z}', 'ணூ'],
    ['Zh', 'ணூ'],
    ['J}', 'தூ'],
    ['Jh', 'தூ'],
    ['E}', 'நூ'],
    ['Eh', 'நூ'],
    ['D}', 'னூ'],
    ['Dh', 'னூ'],
    ['Y}', 'லூ'],
    ['Yh', 'லூ'],
    ['S}', 'ளூ'],
    ['Sh', 'ளூ'],
    ['W}', 'றூ'],
    ['Wh', 'றூ'],
    // Grantha / Ksha alternate -oo with '}'
    ['[}', 'ஜூ'],
    ['\\}', 'ஷூ'],
    [']}', 'ஸூ'],
    ['`}', 'ஹூ'],
    ['f;\\}', 'க்ஷூ'],
    // Legacy '?' (0xBF) ai-kombu encoding found in some Bamini editors
    ['¿f', 'கை'],
    ['¿q', 'ஙை'],
    ['¿r', 'சை'],
    ['¿[', 'ஜை'],
    ['¿Q', 'ஞை'],
    ['¿l', 'டை'],
    ['¿z', 'ணை'],
    ['¿j', 'தை'],
    ['¿e', 'நை'],
    ['¿d', 'னை'],
    ['¿g', 'பை'],
    ['¿k', 'மை'],
    ['¿a', 'யை'],
    ['¿u', 'ரை'],
    ['¿y', 'லை'],
    ['¿s', 'ளை'],
    ['¿t', 'வை'],
    ['¿o', 'ழை'],
    ['¿w', 'றை'],
    ['¿`', 'ஹை'],
    ['¿\\', 'ஷை'],
    ['¿]', 'ஸை'],
    // Punctuation reverse mapping
    ['>', ','],
    ['@', ';'],
  ];

  for (const [bam, uni] of alternates) {
    if (!rev.has(bam)) {
      rev.set(bam, uni);
    }
  }

  return rev;
}

export const UNICODE_TO_BAMINI_TAMIL = buildUnicodeToBaminiMap();

/** Punctuation that collides in Bamini.TTF and has an unambiguous Bamini codepoint */
export const PUNCTUATION_TO_BAMINI = Object.freeze({
  ',': '>',
  ';': '@',
});

export const BAMINI_TO_UNICODE_MAP = buildBaminiToUnicodeMap(UNICODE_TO_BAMINI_TAMIL);

/** Sorted longest-first keys for deterministic forward scanning */
export const FORWARD_KEYS_SORTED = Object.freeze(
  Array.from(UNICODE_TO_BAMINI_TAMIL.keys()).sort((a, b) => b.length - a.length)
);

/** Sorted longest-first keys for deterministic reverse scanning */
export const REVERSE_KEYS_SORTED = Object.freeze(
  Array.from(BAMINI_TO_UNICODE_MAP.keys()).sort((a, b) => b.length - a.length)
);

export const MAX_FORWARD_KEY_LEN = FORWARD_KEYS_SORTED[0].length;
export const MAX_REVERSE_KEY_LEN = REVERSE_KEYS_SORTED[0].length;

/**
 * Exact ASCII codepoints supported natively without glyph collision in Bamini.TTF:
 * space, !, (, ), -, ., 0-9, :, ?, straight quotes ' " (render as smart quotes “ ”),
 * plus whitespace controls (\t, \n, \r).
 */
export const BAMINI_PASSTHROUGH_SAFE_CHARS = new Set([
  ' ', '\t', '\n', '\r', '\u00A0',
  '!', '(', ')', '-', '.', ':', '?', "'", '"',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
]);

/**
 * ASCII symbols that map to Tamil glyphs inside Bamini.TTF; if present in raw input,
 * they are preserved visibly but trigger a Bamini font-collision warning.
 */
export const BAMINI_COLLIDING_ASCII_SYMBOLS = new Set([
  '#', '$', '%', '&', '*', '+', '/', '<', '=', '>', '@',
  '[', '\\', ']', '^', '_', '`', '{', '|', '}', '~',
]);

/** Tamil Unicode block bounds */
export const TAMIL_BLOCK_START = 0x0B80;
export const TAMIL_BLOCK_END = 0x0BFF;

/** Tamil combining marks that cannot validly stand alone without a consonant */
export const TAMIL_DEPENDENT_MARKS = new Set([
  '\u0BBE', '\u0BBF', '\u0BC0', '\u0BC1', '\u0BC2',
  '\u0BC6', '\u0BC7', '\u0BC8', '\u0BCA', '\u0BCB',
  '\u0BCC', '\u0BCD', '\u0BD7',
]);

/** Set of all ASCII codepoints present in C:\WINDOWS\Fonts\Bamini.TTF cmap */
export function isBaminiFontCodepoint(ch) {
  const cp = ch.codePointAt(0);
  return (cp >= 0x20 && cp <= 0x7E) || cp === 0xA0 || cp === 0xA9;
}
