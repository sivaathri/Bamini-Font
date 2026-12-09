import {
  BAMINI_COLLIDING_ASCII_SYMBOLS,
  BAMINI_PASSTHROUGH_SAFE_CHARS,
  TAMIL_BLOCK_END,
  TAMIL_BLOCK_START,
  TAMIL_DEPENDENT_MARKS,
  isBaminiFontCodepoint,
} from './baminiMapping.js';

/**
 * Normalizes Tamil Unicode input to NFC so decomposed sequences
 * (e.g. ஒ + ௗ -> ஔ, ெ + ா -> ொ, ே + ா -> ோ, ெ + ௗ -> ௌ)
 * match canonical mapping rules without altering whitespace or line breaks.
 */
export function normalizeTamilUnicode(inputText) {
  if (typeof inputText !== 'string') {
    return { normalized: '', wasNormalized: false };
  }
  const normalized = inputText.normalize('NFC');
  return {
    normalized,
    wasNormalized: normalized !== inputText,
  };
}

/**
 * Checks whether a single character (code point) belongs to the Unicode Tamil block.
 */
export function isTamilCodePoint(ch) {
  const cp = ch.codePointAt(0);
  return cp >= TAMIL_BLOCK_START && cp <= TAMIL_BLOCK_END;
}

/**
 * Formats a character's Unicode code point as U+XXXX.
 */
export function formatCodePoint(ch) {
  return `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
}

/**
 * Classifies an unmapped character encountered during conversion.
 */
export function classifyUnmappedChar(ch) {
  const cp = ch.codePointAt(0);

  if (isTamilCodePoint(ch)) {
    const reason = TAMIL_DEPENDENT_MARKS.has(ch)
      ? 'Orphaned Tamil vowel sign or pulli without a preceding base consonant'
      : 'Tamil Unicode character has no glyph in the Bamini legacy font';
    return {
      category: 'unsupported_tamil',
      isUnsupported: true,
      reason,
    };
  }

  if (BAMINI_PASSTHROUGH_SAFE_CHARS.has(ch)) {
    return { category: 'safe_passthrough', isUnsupported: false };
  }

  if ((cp >= 0x41 && cp <= 0x5A) || (cp >= 0x61 && cp <= 0x7A)) {
    return { category: 'latin_letter', isUnsupported: false };
  }

  if (BAMINI_COLLIDING_ASCII_SYMBOLS.has(ch)) {
    return { category: 'colliding_ascii_symbol', isUnsupported: false };
  }

  // Common typographic punctuation (dashes, smart quotes, bullets, currency signs, etc.)
  const isTypographicOrCurrency =
    (cp >= 0x2000 && cp <= 0x206F) || // General Punctuation (–, —, ‘, ’, “, ”, •, …)
    (cp >= 0x20A0 && cp <= 0x20CF) || // Currency Symbols (₹, €, etc.)
    cp === 0x00B0 || // Degree °
    cp === 0x00A9 || // ©
    cp === 0x00AE || // ®
    cp === 0x00D7 || // ×
    cp === 0x00F7;   // ÷

  if (isTypographicOrCurrency) {
    return { category: 'typographic_fallback', isUnsupported: false };
  }

  return {
    category: 'unsupported_other',
    isUnsupported: true,
    reason: 'Character is outside the Bamini legacy font encoding',
  };
}

/**
 * Counts characters, words, and lines for editor metrics.
 */
export function computeTextMetrics(text) {
  if (!text) {
    return { characters: 0, words: 0, lines: 0 };
  }
  const characters = Array.from(text).length;
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const lines = text.split(/\r\n|\r|\n/).length;
  return { characters, words, lines };
}

/**
 * Validates the conversion output, round-trip integrity, and Bamini font compatibility.
 */
export function buildConversionValidation({
  rawInput,
  normalizedInput,
  output,
  wasNormalized,
  convertedSegments,
  baminiToUnicodeFn,
  unsupportedMap,
  latinCharsCount,
  collidingSymbolsSet,
  fallbackSymbolsSet,
  tamilSyllableCount,
}) {
  const inputMetrics = computeTextMetrics(rawInput);
  const outputMetrics = computeTextMetrics(output);

  if (!rawInput || !rawInput.trim()) {
    return {
      isValid: false,
      status: 'error',
      summary: 'Input text is empty. Please enter or paste Tamil Unicode text.',
      inputCharCount: inputMetrics.characters,
      outputCharCount: outputMetrics.characters,
      inputMetrics,
      outputMetrics,
      unsupportedCharacters: [],
      warnings: [],
      errors: ['No text provided for conversion.'],
      roundTripVerified: false,
      tamilSyllablesConverted: 0,
      wasNormalized,
    };
  }

  // Verify every converted Tamil/punctuation span against reverse Bamini -> Unicode
  const roundTripMismatches = [];
  let fontGlyphErrors = 0;

  for (const seg of convertedSegments) {
    // Check that every emitted character exists in Bamini.TTF cmap
    for (const outCh of seg.bamini) {
      if (!isBaminiFontCodepoint(outCh)) {
        fontGlyphErrors++;
      }
    }

    // Reverse check using canonical expected Unicode (ஶ்ரீ normalizes to ஸ்ரீ in Bamini)
    const expected = seg.unicode === 'ஶ்ரீ' ? 'ஸ்ரீ' : seg.unicode;
    const recovered = baminiToUnicodeFn(seg.bamini);
    if (recovered !== expected) {
      roundTripMismatches.push({
        original: seg.unicode,
        bamini: seg.bamini,
        recovered,
      });
    }
  }

  const unsupportedCharacters = Array.from(unsupportedMap.values());
  const warnings = [];
  const errors = [];

  if (wasNormalized) {
    warnings.push(
      'Decomposed Tamil Unicode sequences were automatically normalized (NFC) before conversion.'
    );
  }

  if (latinCharsCount > 0) {
    warnings.push(
      'English/Latin letters were preserved as-is. In Microsoft Word, apply a standard font (e.g. Calibri or Arial) to English words because Bamini maps A–Z/a–z to Tamil glyphs.'
    );
  }

  if (collidingSymbolsSet.size > 0) {
    const list = Array.from(collidingSymbolsSet).join(' ');
    warnings.push(
      `ASCII symbol(s) (${list}) were preserved visibly, but collide with Tamil glyphs inside the Bamini font. Format them in a standard font in Microsoft Word.`
    );
  }

  if (fallbackSymbolsSet.size > 0) {
    const list = Array.from(fallbackSymbolsSet).join(' ');
    warnings.push(
      `Typographic symbol(s) (${list}) are not in Bamini.TTF and were preserved visibly (Microsoft Word renders them via fallback font).`
    );
  }

  if (unsupportedCharacters.length > 0) {
    const preview = unsupportedCharacters
      .slice(0, 6)
      .map((u) => `${u.char} (${u.codePoint})`)
      .join(', ');
    const more =
      unsupportedCharacters.length > 6
        ? ` and ${unsupportedCharacters.length - 6} more`
        : '';
    errors.push(
      `Found ${unsupportedCharacters.length} unsupported character type(s): ${preview}${more}. They were preserved visibly in the output.`
    );
  }

  if (roundTripMismatches.length > 0) {
    errors.push(
      `Round-trip validation failed on ${roundTripMismatches.length} Tamil sequence(s).`
    );
  }

  if (fontGlyphErrors > 0) {
    errors.push(
      `${fontGlyphErrors} converted glyph(s) fall outside the verified Bamini.TTF character map.`
    );
  }

  const roundTripVerified =
    roundTripMismatches.length === 0 && fontGlyphErrors === 0;
  const isValid =
    unsupportedCharacters.length === 0 &&
    roundTripVerified &&
    errors.length === 0;

  let status = 'success';
  let summary = 'Conversion successful.';
  if (!isValid) {
    status = 'error';
    summary =
      unsupportedCharacters.length > 0
        ? 'Conversion completed with unsupported character warnings.'
        : 'Conversion validation failed.';
  } else if (warnings.length > 0) {
    status = 'success';
    summary = 'Conversion successful (with Bamini formatting notes).';
  }

  return {
    isValid,
    status,
    summary,
    inputCharCount: inputMetrics.characters,
    outputCharCount: outputMetrics.characters,
    inputMetrics,
    outputMetrics,
    unsupportedCharacters,
    warnings,
    errors,
    roundTripVerified,
    roundTripMismatches,
    tamilSyllablesConverted: tamilSyllableCount,
    wasNormalized,
  };
}
