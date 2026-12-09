import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  UNICODE_TO_BAMINI_TAMIL,
  VOWEL_MAP,
  isBaminiFontCodepoint,
} from './baminiMapping.js';
import {
  baminiToUnicode,
  buildMixedPlainText,
  buildWordClipboardDocument,
  buildWordClipboardHtml,
  cleanTemplateForBamini,
  unicodeToBamini,
} from './unicodeToBamini.js';
import { buildBaminiDocxBytes } from './docxExporter.js';

const INDEPENDENT_VOWELS = ['அ', 'ஆ', 'இ', 'ஈ', 'உ', 'ஊ', 'எ', 'ஏ', 'ஐ', 'ஒ', 'ஓ', 'ஔ', 'ஃ'];
const TAMIL_CONSONANTS = ['க', 'ங', 'ச', 'ஞ', 'ட', 'ண', 'த', 'ந', 'ப', 'ம', 'ய', 'ர', 'ல', 'வ', 'ழ', 'ள', 'ற', 'ன'];
const GRANTHA_CONSONANTS = ['ஜ', 'ஷ', 'ஸ', 'ஹ', 'க்ஷ'];
const VOWEL_SIGNS = ['', '்', 'ா', 'ி', 'ீ', 'ு', 'ூ', 'ெ', 'ே', 'ை', 'ொ', 'ோ', 'ௌ'];

/**
 * Reads the actual cmap code points from C:\WINDOWS\Fonts\Bamini.TTF if available
 * so tests directly verify output against the installed Bamini TrueType font file.
 */
function loadBaminiTtfCodepoints() {
  const ttfPath = 'C:\\WINDOWS\\Fonts\\Bamini.TTF';
  if (!fs.existsSync(ttfPath)) {
    return null;
  }
  const buf = fs.readFileSync(ttfPath);
  const u16 = (o) => buf.readUInt16BE(o);
  const i16 = (o) => buf.readInt16BE(o);
  const u32 = (o) => buf.readUInt32BE(o);

  const numTables = u16(4);
  let cmapOffset = null;
  for (let i = 0; i < numTables; i++) {
    const o = 12 + i * 16;
    if (buf.slice(o, o + 4).toString('ascii') === 'cmap') {
      cmapOffset = u32(o + 8);
      break;
    }
  }
  if (cmapOffset === null) return null;

  const set = new Set();
  const numSub = u16(cmapOffset + 2);
  for (let i = 0; i < numSub; i++) {
    const rec = cmapOffset + 4 + i * 8;
    if (u16(rec) === 3 && u16(rec + 2) === 1) {
      const s = cmapOffset + u32(rec + 4);
      const segCount = u16(s + 6) / 2;
      const ec = s + 14;
      const st = ec + segCount * 2 + 2;
      const dl = st + segCount * 2;
      const rg = dl + segCount * 2;
      for (let k = 0; k < segCount; k++) {
        const endCode = u16(ec + k * 2);
        const startCode = u16(st + k * 2);
        const idDelta = i16(dl + k * 2);
        const idRangeOffset = u16(rg + k * 2);
        if (startCode === 0xffff) continue;
        for (let c = startCode; c <= endCode; c++) {
          let gid =
            idRangeOffset === 0
              ? (c + idDelta) & 0xffff
              : u16(rg + k * 2 + idRangeOffset + (c - startCode) * 2);
          if (idRangeOffset !== 0 && gid !== 0) gid = (gid + idDelta) & 0xffff;
          if (gid !== 0) set.add(c);
        }
      }
    }
  }
  return set;
}

const BAMINI_TTF_CMAP = loadBaminiTtfCodepoints();

function assertAllCharsInBaminiFont(baminiOutput) {
  for (const ch of baminiOutput) {
    if (ch === '\n' || ch === '\r' || ch === '\t') continue;
    assert.ok(
      isBaminiFontCodepoint(ch),
      `Output char '${ch}' (U+${ch.codePointAt(0).toString(16)}) not in Bamini glyph set`
    );
    if (BAMINI_TTF_CMAP) {
      assert.ok(
        BAMINI_TTF_CMAP.has(ch.codePointAt(0)),
        `Output char '${ch}' missing from C:\\WINDOWS\\Fonts\\Bamini.TTF cmap`
      );
    }
  }
}

test('1. Individual Tamil vowels and Aytham convert and round-trip accurately', () => {
  for (const v of INDEPENDENT_VOWELS) {
    const res = unicodeToBamini(v);
    assert.equal(res.isValid, true, `Failed validation for ${v}`);
    assert.equal(res.output, VOWEL_MAP[v]);
    assertAllCharsInBaminiFont(res.output);
    assert.equal(baminiToUnicode(res.output), v, `Round-trip failed for ${v}`);
  }
});

test('2. Every Tamil & Grantha consonant with all vowel combinations + pulli round-trips', () => {
  const allConsonants = [...TAMIL_CONSONANTS, ...GRANTHA_CONSONANTS];
  let count = 0;
  for (const cons of allConsonants) {
    for (const sign of VOWEL_SIGNS) {
      const uni = cons + sign;
      const res = unicodeToBamini(uni);
      assert.equal(res.isValid, true, `Validation failed on ${uni}`);
      assert.ok(res.output.length > 0);
      assertAllCharsInBaminiFont(res.output);
      assert.equal(
        baminiToUnicode(res.output),
        uni,
        `Round-trip mismatch on ${uni} (bamini=${res.output})`
      );
      count++;
    }
  }
  assert.equal(count, 23 * 13);

  // Special Shree forms
  const sri = unicodeToBamini('ஸ்ரீ');
  assert.equal(sri.output, '=');
  assert.equal(sri.isValid, true);
  assert.equal(baminiToUnicode(sri.output), 'ஸ்ரீ');
  assertAllCharsInBaminiFont(sri.output);

  const shree = unicodeToBamini('ஶ்ரீ');
  assert.equal(shree.output, '=');
  assert.equal(shree.isValid, true);
  assert.equal(baminiToUnicode(shree.output), 'ஸ்ரீ');
});

test('3. Exhaustive 2-syllable boundary round-trip check (all 313 x 313 = 97,969 pairs)', () => {
  const syllables = Array.from(UNICODE_TO_BAMINI_TAMIL.keys()).filter((k) => k !== 'ஶ்ரீ');
  // The only 24 pairs that are inherently glyph-identical in Tamil script itself
  // are (ஒ + ள = ஔ) and (<cons>ெ + ள = <cons>ௌ), all using identical Bamini glyphs (`xs`, `n<base>s`).
  const visualIdentities = new Set(['ஒ+ள']);
  for (const cons of [...TAMIL_CONSONANTS, ...GRANTHA_CONSONANTS]) {
    visualIdentities.add(`${cons}ெ+ள`);
  }

  for (let i = 0; i < syllables.length; i++) {
    const s1 = syllables[i];
    for (let j = 0; j < syllables.length; j++) {
      const s2 = syllables[j];
      if (visualIdentities.has(`${s1}+${s2}`)) continue;
      const pair = s1 + s2;
      const bam = unicodeToBamini(pair).output;
      const rt = baminiToUnicode(bam);
      if (rt !== pair) {
        assert.fail(
          `Boundary collision at ${s1} + ${s2} => bamini="${bam}" => rt="${rt}"`
        );
      }
    }
  }
  // Explicitly verify கௌரி and மௌரி (ௌ + ரி) round-trip cleanly
  assert.equal(baminiToUnicode(unicodeToBamini('கௌரி').output), 'கௌரி');
  assert.equal(baminiToUnicode(unicodeToBamini('மௌரி').output), 'மௌரி');
});

test('4. Unicode NFD decomposed sequences normalize cleanly to NFC and convert accurately', () => {
  const nfdCases = [
    ['\u0B95\u0BC6\u0BBE', 'கொ', 'nfh'],
    ['\u0B95\u0BC7\u0BBE', 'கோ', 'Nfh'],
    ['\u0B95\u0BC6\u0BD7', 'கௌ', 'nfs'],
    ['\u0B92\u0BD7', 'ஔ', 'xs'],
  ];
  for (const [nfd, expectedUnicode, expectedBamini] of nfdCases) {
    const res = unicodeToBamini(nfd);
    assert.equal(res.isValid, true);
    assert.equal(res.wasNormalized, true);
    assert.equal(res.output, expectedBamini);
    assert.equal(baminiToUnicode(res.output), expectedUnicode);
  }
});

test('5. Prompt verification tests 1 to 5 match Bamini.TTF glyphs and round-trip cleanly', () => {
  const cases = [
    {
      name: 'Test 1',
      input: 'வீட்டு வாடகை ஒப்பந்தம்',
      expectedBamini: 'tPl;L thlif xg;ge;jk;',
    },
    {
      name: 'Test 2',
      input: 'முதல் தரப்பினர் – வீட்டு உரிமையாளர்',
      expectedBamini: 'Kjy; jug;gpdH – tPl;L chpikahsH',
    },
    {
      name: 'Test 3',
      input: 'இரண்டாம் தரப்பினர் – வாடகைதாரர்',
      expectedBamini: ',uz;lhk; jug;gpdH – thlifjhuH',
    },
    {
      name: 'Test 4',
      input: 'பெயர், தந்தை பெயர், வயது, முகவரி',
      expectedBamini: 'ngaH> je;ij ngaH> taJ> Kfthp',
    },
    {
      name: 'Test 5',
      input: 'மாத வாடகை ரூ. 10000',
      expectedBamini: 'khj thlif &. 10000',
    },
  ];

  for (const tc of cases) {
    const res = unicodeToBamini(tc.input);
    assert.equal(res.isValid, true, `${tc.name} failed validation`);
    assert.equal(res.roundTripVerified, true, `${tc.name} round-trip not verified`);
    assert.equal(res.output, tc.expectedBamini, `${tc.name} mismatch`);
    assert.equal(baminiToUnicode(res.output), tc.input, `${tc.name} full reverse mismatch`);
  }
});

test('6. Alternate legacy Bamini sequences decode properly to Unicode', () => {
  const alternates = [
    ['h;', 'ர்'],
    ['u;', 'ர்'],
    ['H', 'ர்'],
    ['hp', 'ரி'],
    ['up', 'ரி'],
    ['hP', 'ரீ'],
    ['uP', 'ரீ'],
    ['b', 'டி'],
    ['lp', 'டி'],
    ['B', 'டீ'],
    ['lP', 'டீ'],
    ['G+', 'பூ'],
    ['g+', 'பூ'],
    ['Z}', 'ணூ'],
    ['J}', 'தூ'],
    ['E}', 'நூ'],
    ['D}', 'னூ'],
    ['Y}', 'லூ'],
    ['S}', 'ளூ'],
    ['W}', 'றூ'],
    ['#', 'சூ'],
    ['R+', 'சூ'],
    ['[_', 'ஜூ'],
    ['[}', 'ஜூ'],
    ['f;\\', 'க்ஷ'],
    ['f;\\{', 'க்ஷு'],
    ['f;\\_', 'க்ஷூ'],
  ];
  for (const [bam, uni] of alternates) {
    assert.equal(baminiToUnicode(bam), uni, `Alternate decode failed for ${bam}`);
  }
});

test('7. Preserves whitespace, tabs, CRLF/LF newlines, punctuation, numbers, and English text', () => {
  const mixed =
    '1.   பெயர்:\tR. Kumar\r\n' +
    '2.   Aadhaar No: 1234 5678 9012\r\n' +
    '   • முகவரி: No. 14, காந்தி சாலை, சென்னை - 600001.\r\n' +
    '   • வாடகை: ரூ. 10,000/- (10% உயர்வு);';

  const res = unicodeToBamini(mixed);
  assert.equal(res.isValid, true);
  assert.equal(res.roundTripVerified, true);
  assert.ok(res.output.includes('1.   ngaH:\tR. Kumar\r\n'));
  assert.ok(res.output.includes('2.   Aadhaar No: 1234 5678 9012\r\n'));
  assert.ok(res.output.includes('10>000'));
  assert.ok(res.output.endsWith('@'));
  // Ensure compatibility warnings are emitted for English letters and colliding symbols (% and /)
  assert.ok(res.warnings.some((w) => w.includes('English/Latin')));
  assert.ok(res.warnings.some((w) => w.includes('%') && w.includes('/')));
});

test('8. Unsupported characters are preserved visibly and fail validation with clear warnings', () => {
  const input = 'தமிழ் ௐ மற்றும் ௹100 மற்றும் ஶ மற்றும் ்';
  const res = unicodeToBamini(input);
  assert.equal(res.isValid, false);
  assert.equal(res.status, 'error');
  assert.ok(res.unsupportedCharacters.length >= 4);
  assert.ok(res.output.includes('ௐ'));
  assert.ok(res.output.includes('௹'));
  assert.ok(res.output.includes('ஶ'));
  assert.ok(res.output.includes('்'));
  assert.ok(res.errors.length > 0);
});

test('9. Complete multi-paragraph Tamil rental agreement (Test 6) converts accurately and quickly', () => {
  const rentalAgreement = [
    'வீட்டு வாடகை ஒப்பந்தம்',
    '',
    'இந்த வீட்டு வாடகை ஒப்பந்தம் 2026-ஆம் ஆண்டு டிசம்பர் மாதம் 9-ஆம் தேதி கீழ்க்கண்ட இரு தரப்பினருக்கும் இடையே எழுதிக் கொள்ளப்பட்டது.',
    '',
    'முதல் தரப்பினர் – வீட்டு உரிமையாளர்',
    'பெயர்: திரு. சுந்தரமூர்த்தி, தந்தை பெயர்: திரு. நடராஜன், வயது: 52, முகவரி: எண் 24, பாரதியார் தெரு, அண்ணா நகர், சென்னை – 600040.',
    'Aadhaar எண்: 4321 8765 1098',
    '',
    'இரண்டாம் தரப்பினர் – வாடகைதாரர்',
    'பெயர்: திரு. கார்த்திகேயன், தந்தை பெயர்: திரு. பழனிசாமி, வயது: 31, முகவரி: எண் 12, வள்ளுவர் சாலை, மதுரை – 625001.',
    'Aadhaar எண்: 9876 5432 1012',
    '',
    'நிபந்தனைகள்:',
    '1. மாத வாடகை ரூ. 10,000 (பத்தாயிரம் ரூபாய் மட்டும்) ஒவ்வொரு மாதமும் 5-ஆம் தேதிக்குள் செலுத்த வேண்டும்.',
    '2. முன்பணமாக (Advance) ரூ. 50,000 செலுத்தப்பட்டுள்ளது; வீட்டை காலி செய்யும்போது சேதமின்றி ஒப்படைத்தால் திருப்பித் தரப்படும்.',
    '3. மின் கட்டணம் மற்றும் குடிநீர் கட்டணத்தை வாடகைதாரர் தனியாகச் செலுத்த வேண்டும்.',
    '4. இந்த ஒப்பந்தம் 11 மாதங்களுக்குச் செல்லுபடியாகும்; மேலும் புதுப்பிக்க இரு தரப்பினரும் சம்மதிக்கலாம்.',
    '',
    'சாட்சிகள்:',
    '\t• சாட்சி 1: ஸ்ரீனிவாசன், சென்னை',
    '\t• சாட்சி 2: லக்ஷ்மி நாராயணன், மதுரை',
  ].join('\n');

  const res = unicodeToBamini(rentalAgreement);
  assert.equal(res.isValid, true);
  assert.equal(res.roundTripVerified, true);
  assert.equal(res.unsupportedCharacters.length, 0);
  assert.ok(res.output.includes('tPl;L thlif xg;ge;jk;'));
  assert.ok(res.output.includes('Kjy; jug;gpdH – tPl;L chpikahsH'));
  assert.ok(res.output.includes(',uz;lhk; jug;gpdH – thlifjhuH'));
  assert.ok(res.output.includes('khj thlif &. 10>000'));
  assert.ok(res.output.includes('Aadhaar vz;: 4321 8765 1098'));
  assert.ok(res.output.includes('Advance'));
  assert.ok(res.output.includes('=dpthrd;')); // ஸ்ரீனிவாசன்
  assert.ok(res.output.includes('yf;\\;kp')); // லக்ஷ்மி
  assert.equal(res.inputMetrics.lines, 21);
  assert.equal(res.outputMetrics.lines, 21);
});

test('10. Performance on large legal document (>100,000 characters) stays under 250ms', () => {
  const para =
    'இந்த வீட்டு வாடகை ஒப்பந்தம் முதல் தரப்பினர் மற்றும் இரண்டாம் தரப்பினர் இடையே மாத வாடகை ரூ. 10,000 என்ற அடிப்படையில் கையொப்பமிடப்பட்டது.\n';
  const bigDoc = para.repeat(850); // > 110,000 chars
  assert.ok(bigDoc.length > 100000);

  const start = performance.now();
  const res = unicodeToBamini(bigDoc);
  const elapsedMs = performance.now() - start;

  assert.equal(res.isValid, true);
  assert.equal(res.roundTripVerified, true);
  assert.ok(elapsedMs < 250, `Conversion took too long: ${elapsedMs.toFixed(1)}ms`);
});

test('11. Word clipboard HTML isolates Bamini Tamil spans from English, slashes, numbers, and symbols in Nirmala UI', () => {
  const sample = [
    '# வீட்டு வாடகை ஒப்பந்தம்',
    'HOUSE RENTAL AGREEMENT',
    'இந்த வாடகை ஒப்பந்தம் இன்று ____ / ____ / 20____ அன்று எழுதப்படுகிறது.',
    'தந்தை / கணவர் பெயர்: ________',
    'மாத வாடகை ரூ. 10,000',
  ].join('\n');

  const res = unicodeToBamini(sample);
  assert.equal(res.isValid, true);
  assert.equal(res.hasTemplateArtifacts, true);

  const html = buildWordClipboardHtml(res.segments);
  // English, #, /, numbers, punctuation, and ____ must stay in Nirmala UI
  assert.ok(html.includes('<font face="Nirmala UI"># </font>'));
  assert.ok(html.includes('<font face="Nirmala UI">HOUSE RENTAL AGREEMENT</font>'));
  assert.ok(html.includes('<font face="Nirmala UI"> ____ / ____ / 20____ </font>'));
  assert.ok(html.includes('<font face="Nirmala UI"> / </font>'));
  assert.ok(html.includes('<font face="Nirmala UI">: ________</font>'));
  assert.ok(html.includes('<font face="Nirmala UI">. 10,000</font>'));
  // Pure Tamil runs must be styled in Bamini
  assert.ok(html.includes('<font face="Bamini">tPl;L thlif xg;ge;jk;</font>'));
  assert.ok(html.includes('<font face="Bamini">khj thlif &amp;</font>'));
});

test('12. cleanTemplateForBamini removes Markdown markers and converts underscore blanks to dots', () => {
  const raw = '# வீட்டு வாடகை ஒப்பந்தம்\n### **1. முதல் தரப்பினர்**\nபெயர்: ______';
  const cleaned = cleanTemplateForBamini(raw);
  assert.equal(cleaned, 'வீட்டு வாடகை ஒப்பந்தம்\n1. முதல் தரப்பினர்\nபெயர்: ......');

  const res = unicodeToBamini(cleaned);
  assert.equal(res.isValid, true);
  assert.ok(!res.output.includes('#'));
  assert.ok(!res.output.includes('_'));
  assert.equal(res.warnings.length, 0);
});

test('13. wordSafe mode converts ____ blanks to Word <u>&nbsp;</u> underlines and preserves bold **...** runs', () => {
  const sample = [
    '# வீட்டு வாடகை ஒப்பந்தம்',
    'பெயர்: ________________',
    '**குறிப்பு:** தேவையான முத்திரைத்தாள்.',
  ].join('\n');

  const res = unicodeToBamini(sample, { wordSafe: true });
  assert.equal(res.isValid, true);
  assert.equal(res.wordSafeApplied, true);
  assert.ok(!res.output.includes('#'));
  assert.ok(!res.output.includes('*'));
  assert.ok(!res.output.includes('_'));
  assert.ok(res.output.includes('ngaH: ................'));

  const html = buildWordClipboardHtml(res.segments);
  assert.ok(!html.includes('<!DOCTYPE'));
  assert.ok(!html.includes('<!--StartFragment-->'));
  assert.ok(html.includes('<strong><span style="font-family:\'Bamini\',serif;mso-ascii-font-family:\'Bamini\';mso-hansi-font-family:\'Bamini\';mso-bidi-font-family:\'Bamini\';font-size:12pt;"><font face="Bamini">tPl;L thlif xg;ge;jk;</font></span></strong>'));
  assert.ok(html.includes('<u style="text-decoration:underline;"><span style="font-family:\'Bamini\',serif;mso-ascii-font-family:\'Bamini\';mso-hansi-font-family:\'Bamini\';font-size:12pt;"><font face="Bamini">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</font></span></u>'));
  assert.ok(html.includes('<strong><span style="font-family:\'Bamini\',serif;mso-ascii-font-family:\'Bamini\';mso-hansi-font-family:\'Bamini\';mso-bidi-font-family:\'Bamini\';font-size:12pt;"><font face="Bamini">Fwpg;G</font></span></strong>'));
  assert.ok(html.includes('<strong><span lang="EN-US" style="font-family:\'Nirmala UI\',sans-serif;mso-ascii-font-family:\'Nirmala UI\';mso-hansi-font-family:\'Nirmala UI\';mso-bidi-font-family:\'Nirmala UI\';font-size:12pt;"><font face="Nirmala UI">:</font></span></strong>'));
});

test('14. buildBaminiDocxBytes creates a valid Word .docx ZIP isolating Bamini and Nirmala UI runs with bold on **...**', () => {
  const sample = '**குறிப்பு:** 23:12 . / * - + / ? . > < \' " ; : ] } [ { = - ) ( * & ^ % $ # @ ! தேவையான';
  const res = unicodeToBamini(sample, { wordSafe: true });
  const zipBytes = buildBaminiDocxBytes(res.segments);

  // Verify PKZIP local file header signature PK\x03\x04 and End of Central Directory PK\x05\x06
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  const zipText = Buffer.from(zipBytes).toString('utf8');
  assert.ok(zipText.includes('[Content_Types].xml'));
  assert.ok(zipText.includes('_rels/.rels'));
  assert.ok(zipText.includes('word/document.xml'));
  assert.ok(zipText.includes('<w:b/><w:bCs/>'));
  assert.ok(zipText.includes('<w:rFonts w:ascii="Bamini" w:hAnsi="Bamini" w:cs="Bamini"/>'));
  assert.ok(zipText.includes('<w:rFonts w:ascii="Nirmala UI" w:hAnsi="Nirmala UI" w:cs="Nirmala UI"/>'));
  assert.ok(zipText.includes('Fwpg;G'));
  assert.ok(zipText.includes('23:12 . / * - + / ? . &gt; &lt; &apos; &quot; ; : ] } [ { = - ) ( * &amp; ^ % $ # @ !'));
});

test('15. buildWordClipboardDocument wraps fragment with Word HTML headers and isolates symbols in Nirmala UI', () => {
  const sample = 'வீட்டு வாடகை #2026: ₹10,000/- (5%) [RENT_001] owner@example.com ! @ # $ % ^ & *';
  const res = unicodeToBamini(sample, { wordSafe: true });
  const docHtml = buildWordClipboardDocument(res.segments);

  assert.ok(docHtml.includes('urn:schemas-microsoft-com:office:word'));
  assert.ok(docHtml.includes('<!--StartFragment-->'));
  assert.ok(docHtml.includes('<!--EndFragment-->'));
  assert.ok(docHtml.includes("mso-ascii-font-family:'Nirmala UI'"));
  assert.ok(docHtml.includes("mso-ascii-font-family:'Bamini'"));
  assert.ok(docHtml.includes('<font face="Nirmala UI"> #2026: ₹10,000/- (5%) [RENT_001] owner@example.com ! @ # $ % ^ &amp; *</font>'));
  assert.ok(docHtml.includes('<font face="Bamini">tPl;L thlif</font>'));
  assert.ok(!docHtml.includes('<strong>'));
});

test('16. Mandatory Client Test: special characters remain 100% literal in Nirmala UI alongside Bamini Tamil paragraph', () => {
  const specials = '!@#$%^&*()_+=-]\\[\';/.,<>?":{}|/*-+';
  const input = [
    specials,
    '',
    '**குறிப்பு:** தேவையான முத்திரைத்தாள், முத்திரைத்தீர்வை மற்றும் பதிவு தொடர்பான விதிகள் இடம் மற்றும் ஒப்பந்தத்தின் தன்மையைப் பொறுத்து மாறுபடும். கையொப்பமிடுவதற்கு முன்பு உள்ளூர் வழக்கறிஞர் அல்லது ஆவண எழுத்தரிடம் சரிபார்க்கவும்.',
  ].join('\n');

  const res = unicodeToBamini(input, { wordSafe: true });
  assert.equal(res.isValid, true);
  assert.equal(res.segments[0].text, specials);
  assert.equal(res.segments[0].fontFamily, 'Nirmala UI');

  const html = buildWordClipboardHtml(res.segments);
  assert.ok(html.includes('<font face="Nirmala UI">!@#$%^&amp;*()_+=-]\\[\';/.,&lt;&gt;?&quot;:{}|/*-+</font>'));
  assert.ok(html.includes('<strong><span style="font-family:\'Bamini\',serif;mso-ascii-font-family:\'Bamini\';mso-hansi-font-family:\'Bamini\';mso-bidi-font-family:\'Bamini\';font-size:12pt;"><font face="Bamini">Fwpg;G</font></span></strong>'));
  assert.ok(html.includes('<font face="Bamini">Njitahd Kj;jpiuj;jhs;</font>'));
  assert.ok(html.includes('<font face="Nirmala UI">, </font>'));

  const mixedPlain = buildMixedPlainText(res.segments);
  assert.ok(mixedPlain.startsWith(specials));
});
