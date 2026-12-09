import {
  BAMINI_PASSTHROUGH_SAFE_CHARS,
  BAMINI_TO_UNICODE_MAP,
  MAX_FORWARD_KEY_LEN,
  MAX_REVERSE_KEY_LEN,
  PUNCTUATION_TO_BAMINI,
  UNICODE_TO_BAMINI_TAMIL,
} from './baminiMapping.js';
import {
  buildConversionValidation,
  classifyUnmappedChar,
  formatCodePoint,
  normalizeTamilUnicode,
} from './unicodeValidation.js';

function pushRawToken(rawTokens, text, kind) {
  const prev = rawTokens[rawTokens.length - 1];
  if (prev && prev.kind === kind && kind !== 'newline') {
    prev.text += text;
  } else {
    rawTokens.push({ text, kind });
  }
}

/**
 * Converts a plain normalized Unicode segment into raw Bamini output + typed tokens,
 * accumulating validation stats into the shared state object.
 */
function convertUnicodeChunk(chunk, state) {
  const outParts = [];
  const rawTokens = [];
  let i = 0;
  const len = chunk.length;

  while (i < len) {
    let matchedUni = null;
    let matchedBam = null;

    const maxWindow = Math.min(MAX_FORWARD_KEY_LEN, len - i);
    for (let w = maxWindow; w >= 1; w--) {
      const sub = chunk.slice(i, i + w);
      const mapped = UNICODE_TO_BAMINI_TAMIL.get(sub);
      if (mapped !== undefined) {
        matchedUni = sub;
        matchedBam = mapped;
        break;
      }
    }

    if (matchedBam !== null) {
      outParts.push(matchedBam);
      pushRawToken(rawTokens, matchedBam, 'bamini');
      state.convertedSegments.push({ unicode: matchedUni, bamini: matchedBam });
      state.tamilSyllableCount++;
      i += matchedUni.length;
      continue;
    }

    const cp = chunk.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    const step = ch.length;

    if (Object.prototype.hasOwnProperty.call(PUNCTUATION_TO_BAMINI, ch)) {
      const punctBam = PUNCTUATION_TO_BAMINI[ch];
      outParts.push(punctBam);
      // Keep literal ',' and ';' in Nirmala UI runs so mixed-font Word output never
      // mutates special characters into '>' or '@'.
      pushRawToken(rawTokens, ch, 'latin');
      state.convertedSegments.push({ unicode: ch, bamini: punctBam });
      i += step;
      continue;
    }

    outParts.push(ch);
    const info = classifyUnmappedChar(ch);

    if (info.isUnsupported) {
      const key = formatCodePoint(ch);
      const existing = state.unsupportedMap.get(key);
      if (existing) {
        existing.count++;
      } else {
        state.unsupportedMap.set(key, {
          char: ch,
          codePoint: key,
          count: 1,
          reason: info.reason,
        });
      }
      pushRawToken(rawTokens, ch, 'latin');
    } else if (info.category === 'latin_letter') {
      state.latinCharsCount++;
      pushRawToken(rawTokens, ch, 'latin');
    } else if (info.category === 'colliding_ascii_symbol') {
      state.collidingSymbolsSet.add(ch);
      pushRawToken(rawTokens, ch, 'latin');
    } else if (info.category === 'typographic_fallback') {
      state.fallbackSymbolsSet.add(ch);
      pushRawToken(rawTokens, ch, 'latin');
    } else if (ch === '\n' || ch === '\r') {
      pushRawToken(rawTokens, ch, 'newline');
    } else if (ch === ' ' || ch === '\t' || ch === '\u00A0') {
      pushRawToken(rawTokens, ch, 'neutral');
    } else {
      // Every digit, punctuation mark, bracket, quote, or symbol stays literal in Nirmala UI
      pushRawToken(rawTokens, ch, 'latin');
    }

    i += step;
  }

  return { text: outParts.join(''), rawTokens };
}

/**
 * Splits a normalized input string into styled spans when `wordSafe` is enabled:
 * - Markdown `# Heading` becomes bold without `#`
 * - Markdown `**bold**` becomes bold without `**`
 * - Underscore fill-in lines `____` (2+) become Word-safe underlined blanks
 */
function parseWordSafeRuns(normalized) {
  const runs = [];
  // Split preserving exact line breaks (\r\n, \r, \n)
  const parts = normalized.split(/(\r\n|\r|\n)/);

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    if (!part) continue;
    if (part === '\r\n' || part === '\r' || part === '\n') {
      runs.push({ type: 'newline', text: part });
      continue;
    }

    let line = part;
    let lineBold = false;
    const headingMatch = line.match(/^(\s*)#{1,6}\s+(.*)$/);
    if (headingMatch) {
      if (headingMatch[1]) {
        runs.push({ type: 'text', text: headingMatch[1], bold: false });
      }
      line = headingMatch[2];
      lineBold = true;
    }

    // Tokenize `**bold**` and `_{2,}` blanks inside the line
    const pattern = /(\*\*[^*\n]+\*\*|_{2,})/g;
    let lastIdx = 0;
    let match;
    while ((match = pattern.exec(line)) !== null) {
      if (match.index > lastIdx) {
        runs.push({
          type: 'text',
          text: line.slice(lastIdx, match.index),
          bold: lineBold,
        });
      }
      const token = match[0];
      if (token.startsWith('**')) {
        runs.push({
          type: 'text',
          text: token.slice(2, -2),
          bold: true,
        });
      } else {
        runs.push({
          type: 'blank',
          length: token.length,
        });
      }
      lastIdx = pattern.lastIndex;
    }
    if (lastIdx < line.length) {
      runs.push({
        type: 'text',
        text: line.slice(lastIdx),
        bold: lineBold,
      });
    }
  }

  return runs;
}

/**
 * Converts Tamil Unicode text into verified HaranGraph / Suratha-Bamini legacy text,
 * returning converted text, typed Word font segments, and validation metadata.
 *
 * @param {string} inputText
 * @param {{ wordSafe?: boolean }} [options]
 */
export function unicodeToBamini(inputText, options = {}) {
  const wordSafe = Boolean(options?.wordSafe);

  if (typeof inputText !== 'string') {
    const empty = buildConversionValidation({
      rawInput: '',
      normalizedInput: '',
      output: '',
      wasNormalized: false,
      convertedSegments: [],
      baminiToUnicodeFn: baminiToUnicode,
      unsupportedMap: new Map(),
      latinCharsCount: 0,
      collidingSymbolsSet: new Set(),
      fallbackSymbolsSet: new Set(),
      tamilSyllableCount: 0,
    });
    return {
      output: '',
      segments: [],
      hasTemplateArtifacts: false,
      wordSafeApplied: wordSafe,
      ...empty,
    };
  }

  const { normalized, wasNormalized } = normalizeTamilUnicode(inputText);
  const state = {
    convertedSegments: [],
    unsupportedMap: new Map(),
    collidingSymbolsSet: new Set(),
    fallbackSymbolsSet: new Set(),
    latinCharsCount: 0,
    tamilSyllableCount: 0,
  };

  let output = '';
  let segments = [];

  if (!wordSafe) {
    const chunkRes = convertUnicodeChunk(normalized, state);
    output = chunkRes.text;
    segments = mergeFontSegments(chunkRes.rawTokens);
  } else {
    const runs = parseWordSafeRuns(normalized);
    const outParts = [];

    for (const run of runs) {
      if (run.type === 'newline') {
        outParts.push(run.text);
        segments.push({ text: run.text, fontType: 'bamini', fontFamily: 'Bamini', bold: false });
      } else if (run.type === 'blank') {
        // Use Bamini-safe dots in plain text, and real underlined spaces in Word HTML
        const dots = '.'.repeat(run.length);
        outParts.push(dots);
        segments.push({
          text: dots,
          fontType: 'bamini',
          fontFamily: 'Bamini',
          bold: false,
          underlineBlankLength: run.length,
        });
      } else {
        const chunkRes = convertUnicodeChunk(run.text, state);
        outParts.push(chunkRes.text);
        const chunkSegs = mergeFontSegments(chunkRes.rawTokens);
        for (const s of chunkSegs) {
          segments.push({ ...s, bold: Boolean(run.bold) });
        }
      }
    }
    output = outParts.join('');
    segments = coalesceSegments(segments);
  }

  const validation = buildConversionValidation({
    rawInput: inputText,
    normalizedInput: normalized,
    output,
    wasNormalized,
    convertedSegments: state.convertedSegments,
    baminiToUnicodeFn: baminiToUnicode,
    unsupportedMap: state.unsupportedMap,
    latinCharsCount: state.latinCharsCount,
    collidingSymbolsSet: state.collidingSymbolsSet,
    fallbackSymbolsSet: state.fallbackSymbolsSet,
    tamilSyllableCount: state.tamilSyllableCount,
  });

  const hasTemplateArtifacts =
    /(^|\n)\s{0,3}#{1,6}\s+/.test(normalized) ||
    /\*\*[^*\n]+\*\*/.test(normalized) ||
    /_{2,}/.test(normalized) ||
    /\//.test(normalized);

  return {
    output,
    segments,
    hasTemplateArtifacts,
    wordSafeApplied: wordSafe,
    ...validation,
  };
}

function coalesceSegments(items) {
  const merged = [];
  for (const item of items) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      !prev.underlineBlankLength &&
      !item.underlineBlankLength &&
      prev.fontType === item.fontType &&
      Boolean(prev.bold) === Boolean(item.bold)
    ) {
      prev.text += item.text;
    } else {
      merged.push({ ...item });
    }
  }
  return merged;
}

/**
 * Resolves neutral whitespace/digits/safe punctuation to neighboring font runs
 * so Tamil paragraphs stay contiguous in Bamini while English phrases, numbers
 * inside English/blanks (like `20____`), and symbols stay contiguous in Calibri.
 */
function mergeFontSegments(tokens) {
  const n = tokens.length;
  if (n === 0) return [];

  // Backward pass to find next strong font on the same line in O(n)
  const nextStrongArr = new Array(n);
  let nextStrong = null;
  for (let i = n - 1; i >= 0; i--) {
    const k = tokens[i].kind;
    if (k === 'newline') {
      nextStrong = null;
    } else if (k === 'bamini' || k === 'latin') {
      nextStrong = k;
    }
    nextStrongArr[i] = nextStrong;
  }

  const resolved = new Array(n);
  let lastStrong = null;

  for (let i = 0; i < n; i++) {
    const tok = tokens[i];
    if (tok.kind === 'newline') {
      resolved[i] = { text: tok.text, fontType: 'bamini', fontFamily: 'Bamini', bold: false };
      lastStrong = null;
      continue;
    }
    if (tok.kind === 'bamini' || tok.kind === 'latin') {
      const fontFamily = tok.kind === 'bamini' ? 'Bamini' : 'Nirmala UI';
      resolved[i] = { text: tok.text, fontType: tok.kind, fontFamily, bold: false };
      lastStrong = tok.kind;
      continue;
    }

    const ns = nextStrongArr[i];
    // Only keep whitespace inside Bamini when directly between two Tamil runs
    const fontType = lastStrong === 'bamini' && ns === 'bamini' ? 'bamini' : 'latin';
    const fontFamily = fontType === 'bamini' ? 'Bamini' : 'Nirmala UI';

    resolved[i] = { text: tok.text, fontType, fontFamily, bold: false };
  }

  return coalesceSegments(resolved);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTextForWordHtml(text, isLineStart) {
  let escaped = escapeHtml(text);
  escaped = escaped.replace(
    /\t/g,
    '<span style="mso-tab-count:1">&nbsp;&nbsp;&nbsp;&nbsp;</span>'
  );
  if (isLineStart && escaped.startsWith(' ')) {
    escaped = '&nbsp;' + escaped.slice(1);
  }
  return escaped.replace(/ {2,}/g, (spaces) => ' ' + '&nbsp;'.repeat(spaces.length - 1));
}

/**
 * Builds plain text matching the mixed-font Word runs (Tamil as Bamini codes,
 * literal special characters/English/numbers unchanged) for the text/plain
 * companion alongside text/html during COPY FOR WORD.
 *
 * @param {Array<{ text: string, underlineBlankLength?: number }>} segments
 * @returns {string}
 */
export function buildMixedPlainText(segments) {
  if (!Array.isArray(segments) || segments.length === 0) return '';
  return segments
    .map((seg) => (seg.underlineBlankLength ? '_'.repeat(seg.underlineBlankLength) : seg.text))
    .join('');
}

/**
 * Builds a Microsoft Word-compatible HTML clipboard fragment (`text/html`)
 * that applies `Bamini` font only to converted Tamil runs, `Nirmala UI` to
 * literal special characters, English text, and numbers, `<strong>` to bold
 * Markdown runs, and underlined spaces (`<u>&nbsp;...</u>`) for `____` blanks.
 *
 * @param {Array<{ text: string, fontType: 'bamini' | 'latin', fontFamily?: string, bold?: boolean, underlineBlankLength?: number }>} segments
 * @returns {string}
 */
export function buildWordClipboardHtml(segments) {
  const lines = [[]];
  for (const seg of segments) {
    if (seg.underlineBlankLength) {
      lines[lines.length - 1].push(seg);
      continue;
    }
    const parts = seg.text.split(/\r\n|\r|\n/);
    for (let p = 0; p < parts.length; p++) {
      if (p > 0) {
        lines.push([]);
      }
      if (parts[p].length > 0) {
        lines[lines.length - 1].push({
          ...seg,
          text: parts[p],
        });
      }
    }
  }

  const paragraphsHtml = lines
    .map((lineSegs) => {
      if (lineSegs.length === 0) {
        return '<p style="margin:0;line-height:1.5;font-family:\'Nirmala UI\',sans-serif;font-size:12pt;">&nbsp;</p>';
      }
      const spans = lineSegs
        .map((seg, idx) => {
          if (seg.underlineBlankLength) {
            const spaces = '&nbsp;'.repeat(seg.underlineBlankLength);
            return `<u style="text-decoration:underline;"><span style="font-family:'Bamini',serif;mso-ascii-font-family:'Bamini';mso-hansi-font-family:'Bamini';font-size:12pt;"><font face="Bamini">${spaces}</font></span></u>`;
          }
          const isBamini = seg.fontType === 'bamini';
          const face = isBamini ? 'Bamini' : 'Nirmala UI';
          const familyCss = isBamini
            ? "'Bamini',serif;mso-ascii-font-family:'Bamini';mso-hansi-font-family:'Bamini';mso-bidi-font-family:'Bamini';"
            : "'Nirmala UI',sans-serif;mso-ascii-font-family:'Nirmala UI';mso-hansi-font-family:'Nirmala UI';mso-bidi-font-family:'Nirmala UI';";
          const langAttr = isBamini ? '' : ' lang="EN-US"';
          const inner = formatTextForWordHtml(seg.text, idx === 0);
          const spanHtml = `<span${langAttr} style="font-family:${familyCss}font-size:12pt;"><font face="${face}">${inner}</font></span>`;
          return seg.bold ? `<strong>${spanHtml}</strong>` : spanHtml;
        })
        .join('');
      return `<p style="margin:0;line-height:1.5;font-family:'Nirmala UI',sans-serif;font-size:12pt;">${spans}</p>`;
    })
    .join('');

  // Return an inner fragment only; Chromium adds the CF_HTML <html><body><!--StartFragment--> wrapper.
  return `<div style="font-family:'Nirmala UI',sans-serif;font-size:12pt;color:#000000;">${paragraphsHtml}</div>`;
}

/**
 * Wraps the Word HTML fragment in a complete Word-namespace HTML document with
 * `<!--StartFragment-->` markers so copying via clipboardData preserves
 * `mso-ascii-font-family` and font runs verbatim in Microsoft Word.
 *
 * @param {Array<{ text: string, fontType: 'bamini' | 'latin', bold?: boolean, underlineBlankLength?: number }>} segments
 * @returns {string}
 */
export function buildWordClipboardDocument(segments) {
  const fragment = buildWordClipboardHtml(segments);
  return [
    '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">',
    '<head>',
    '<meta charset="utf-8">',
    '<style>p { margin: 0; font-size: 12pt; }</style>',
    '</head>',
    '<body lang="EN-US">',
    '<!--StartFragment-->',
    fragment,
    '<!--EndFragment-->',
    '</body>',
    '</html>',
  ].join('');
}

/**
 * Optional explicit helper to clean Markdown heading hashes (`#`, `###`),
 * bold markers (`**...**`), and Bamini-incompatible underscore blanks (`____`)
 * into Bamini-safe dots (`....`).
 *
 * @param {string} inputText
 * @returns {string}
 */
export function cleanTemplateForBamini(inputText) {
  if (typeof inputText !== 'string') return '';
  return inputText
    .replace(/^(\s*)#{1,6}\s+/gm, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/_{2,}/g, (match) => '.'.repeat(match.length));
}

function isInvalidLookahead(matchedBam, baminiText, nextIndex) {
  const nextChar = baminiText[nextIndex];
  if (!nextChar) return false;
  if (
    matchedBam.endsWith('h') &&
    (nextChar === 'p' || nextChar === 'P' || nextChar === ';')
  ) {
    return true;
  }
  if (
    matchedBam === 'xs' ||
    (matchedBam.startsWith('n') && matchedBam.endsWith('s') && matchedBam.length >= 3)
  ) {
    if (nextChar === ';' || nextChar === 'p' || nextChar === 'P') {
      return true;
    }
    if (nextChar === 'h') {
      const afterH = baminiText[nextIndex + 1];
      if (afterH !== 'p' && afterH !== 'P' && afterH !== ';') {
        return true;
      }
    }
  }
  return false;
}

/**
 * Converts Bamini legacy text back into Tamil Unicode using deterministic
 * longest-match-first matching.
 *
 * @param {string} baminiText
 * @returns {string}
 */
export function baminiToUnicode(baminiText) {
  if (typeof baminiText !== 'string' || baminiText.length === 0) {
    return '';
  }

  const outParts = [];
  let i = 0;
  const len = baminiText.length;

  while (i < len) {
    let matchedBam = null;
    let matchedUni = null;

    const maxWindow = Math.min(MAX_REVERSE_KEY_LEN, len - i);
    for (let w = maxWindow; w >= 1; w--) {
      const sub = baminiText.slice(i, i + w);
      const mapped = BAMINI_TO_UNICODE_MAP.get(sub);
      if (mapped !== undefined) {
        if (isInvalidLookahead(sub, baminiText, i + w)) {
          continue;
        }
        matchedBam = sub;
        matchedUni = mapped;
        break;
      }
    }

    if (matchedUni !== null) {
      outParts.push(matchedUni);
      i += matchedBam.length;
      continue;
    }

    const cp = baminiText.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    outParts.push(ch);
    i += ch.length;
  }

  return outParts.join('');
}
