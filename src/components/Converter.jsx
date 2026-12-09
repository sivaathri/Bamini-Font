import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Eraser,
  Eye,
  FileCode2,
  RotateCcw,
} from 'lucide-react';
import TextEditor from './TextEditor.jsx';
import {
  buildMixedPlainText,
  buildWordClipboardHtml,
  unicodeToBamini,
} from '../utils/unicodeToBamini.js';
import { buildBaminiDocxBlob } from '../utils/docxExporter.js';
import { computeTextMetrics } from '../utils/unicodeValidation.js';

/**
 * Detects whether the browser actually exposes the locally installed Bamini TTF font
 * by comparing proportional Bamini glyph widths ('P' is ultra-narrow, 'z' is wide)
 * against fixed-width monospace fallback.
 */
function detectLocalBaminiFont() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.font = '32px monospace';
    const baseP = ctx.measureText('PPPPPPPPPP').width;
    const baseZ = ctx.measureText('zzzzzzzzzz').width;
    ctx.font = "32px 'BaminiLocal', 'Bamini', 'Bamini Plain', monospace";
    const bamP = ctx.measureText('PPPPPPPPPP').width;
    const bamZ = ctx.measureText('zzzzzzzzzz').width;
    return Math.abs(bamP - baseP) > 2 || Math.abs(bamZ - baseZ) > 2 || Math.abs(bamZ - bamP) > 10;
  } catch {
    return false;
  }
}

const LARGE_TEXT_CHAR_THRESHOLD = 300;
const LARGE_TEXT_LINE_THRESHOLD = 5;

const SAMPLE_TEXTS = [
  {
    label: 'வீட்டு வாடகை தலைப்பு',
    text: 'வீட்டு வாடகை ஒப்பந்தம்\nமுதல் தரப்பினர் – வீட்டு உரிமையாளர்\nஇரண்டாம் தரப்பினர் – வாடகைதாரர்\nபெயர், தந்தை பெயர், வயது, முகவரி\nமாத வாடகை ரூ. 10000',
  },
  {
    label: 'முழு வாடகை ஒப்பந்தம்',
    text: [
      'வீட்டு வாடகை ஒப்பந்தம்',
      '',
      'இந்த வீட்டு வாடகை ஒப்பந்தம் 2026-ஆம் ஆண்டு டிசம்பர் மாதம் 9-ஆம் தேதி கீழ்க்கண்ட இரு தரப்பினருக்கும் இடையே எழுதிக் கொள்ளப்பட்டது.',
      '',
      'முதல் தரப்பினர் – வீட்டு உரிமையாளர்',
      'பெயர்: திரு. சுந்தரமூர்த்தி, தந்தை பெயர்: திரு. நடராஜன், வயது: 52',
      'முகவரி: எண் 24, பாரதியார் தெரு, அண்ணா நகர், சென்னை – 600040.',
      'Aadhaar எண்: 4321 8765 1098',
      '',
      'இரண்டாம் தரப்பினர் – வாடகைதாரர்',
      'பெயர்: திரு. கார்த்திகேயன், தந்தை பெயர்: திரு. பழனிசாமி, வயது: 31',
      'முகவரி: எண் 12, வள்ளுவர் சாலை, மதுரை – 625001.',
      'Aadhaar எண்: 9876 5432 1012',
      '',
      'நிபந்தனைகள்:',
      '1. மாத வாடகை ரூ. 10,000 ஒவ்வொரு மாதமும் 5-ஆம் தேதிக்குள் செலுத்த வேண்டும்.',
      '2. முன்பணமாக (Advance) ரூ. 50,000 செலுத்தப்பட்டுள்ளது.',
      '3. மின் கட்டணம் மற்றும் குடிநீர் கட்டணத்தை வாடகைதாரர் தனியாகச் செலுத்த வேண்டும்.',
      '',
      'சாட்சிகள்:',
      '• சாட்சி 1: ஸ்ரீனிவாசன், சென்னை',
      '• சாட்சி 2: லக்ஷ்மி நாராயணன், மதுரை',
    ].join('\n'),
  },
];

export default function Converter() {
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [conversionResult, setConversionResult] = useState(null);
  const [isConverting, setIsConverting] = useState(false);

  const [outputView, setOutputView] = useState('preview'); // 'preview' | 'codes'
  const [wordSafeMode, setWordSafeMode] = useState(true);
  const [hasLocalBamini, setHasLocalBamini] = useState(false);
  const [clipboardFeedback, setClipboardFeedback] = useState('');
  const [copiedMode, setCopiedMode] = useState(null); // 'word' | 'raw' | null
  const [confirmClearMode, setConfirmClearMode] = useState(null); // 'input' | 'all' | null

  const feedbackTimerRef = useRef(null);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    setHasLocalBamini(detectLocalBaminiFont());
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        setHasLocalBamini(detectLocalBaminiFont());
      });
    }
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const inputMetrics = useMemo(() => computeTextMetrics(inputText), [inputText]);
  const outputMetrics = useMemo(() => computeTextMetrics(outputText), [outputText]);

  const isLargeInput =
    inputMetrics.characters >= LARGE_TEXT_CHAR_THRESHOLD ||
    inputMetrics.lines >= LARGE_TEXT_LINE_THRESHOLD;

  function showTemporaryFeedback(message) {
    setClipboardFeedback(message);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setClipboardFeedback('');
    }, 3500);
  }

  function runConversion(textToConvert = inputText, nextWordSafe = wordSafeMode) {
    if (!textToConvert || !textToConvert.trim()) {
      const emptyResult = unicodeToBamini(textToConvert, { wordSafe: nextWordSafe });
      setOutputText('');
      setConversionResult(emptyResult);
      return;
    }

    if (textToConvert.length > 40000) {
      setIsConverting(true);
      setTimeout(() => {
        const result = unicodeToBamini(textToConvert, { wordSafe: nextWordSafe });
        setOutputText(result.output);
        setConversionResult(result);
        setIsConverting(false);
      }, 0);
      return;
    }

    const result = unicodeToBamini(textToConvert, { wordSafe: nextWordSafe });
    setOutputText(result.output);
    setConversionResult(result);
  }

  async function handlePaste() {
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        showTemporaryFeedback(
          'Clipboard paste is unavailable in this browser context. Please press Ctrl+V inside the input box.'
        );
        return;
      }
      const pasted = await navigator.clipboard.readText();
      if (!pasted) {
        showTemporaryFeedback('Clipboard is empty.');
        return;
      }
      setInputText(pasted);
      setClipboardFeedback('');
    } catch {
      showTemporaryFeedback(
        'Clipboard access was denied. Please grant permission or press Ctrl+V directly in the input box.'
      );
    }
  }

  function markCopied(mode) {
    setCopiedMode(mode);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedMode(null);
    }, 2500);
  }

  async function handleCopyForWord() {
    if (!outputText || !conversionResult?.segments?.length) return;
    const fragmentHtml = buildWordClipboardHtml(conversionResult.segments);
    const mixedPlain = buildMixedPlainText(conversionResult.segments);

    // 1. Primary: synchronous copy-event interception with a temporary non-collapsed
    //    selection so Chromium writes both text/html (keeping mso-* font rules and
    //    per-run Bamini / Nirmala UI fonts intact) and text/plain verbatim.
    try {
      let handled = false;
      const onCopy = (e) => {
        if (!e.clipboardData) return;
        e.preventDefault();
        e.clipboardData.setData('text/html', fragmentHtml);
        e.clipboardData.setData('text/plain', mixedPlain);
        handled = true;
      };

      const selection = window.getSelection();
      const savedRanges = [];
      for (let i = 0; i < selection.rangeCount; i++) {
        savedRanges.push(selection.getRangeAt(i));
      }

      const dummy = document.createElement('span');
      dummy.textContent = 'bamini-word-copy';
      dummy.style.position = 'fixed';
      dummy.style.left = '-99999px';
      dummy.style.top = '0';
      document.body.appendChild(dummy);

      document.addEventListener('copy', onCopy);
      try {
        const range = document.createRange();
        range.selectNodeContents(dummy);
        selection.removeAllRanges();
        selection.addRange(range);
        document.execCommand('copy');
      } finally {
        document.removeEventListener('copy', onCopy);
        selection.removeAllRanges();
        for (const r of savedRanges) {
          selection.addRange(r);
        }
        document.body.removeChild(dummy);
      }

      if (handled) {
        markCopied('word');
        return;
      }
    } catch {
      // Fall through to async ClipboardItem API
    }

    // 2. Fallback: async ClipboardItem rich HTML + plain text
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const item = new ClipboardItem({
          'text/html': new Blob([fragmentHtml], { type: 'text/html' }),
          'text/plain': new Blob([mixedPlain], { type: 'text/plain' }),
        });
        await navigator.clipboard.write([item]);
        markCopied('word');
        return;
      }
    } catch {
      // Fall through to plain text clipboard fallback
    }

    // 3. Last resort: plain text only (fonts cannot be embedded)
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(mixedPlain);
        markCopied('word');
        showTemporaryFeedback(
          'Copied plain text only (your browser blocked rich Word HTML formatting). Use Download Word (.docx) to keep special characters in Nirmala UI.'
        );
        return;
      }
    } catch {
      // Ignore
    }
    showTemporaryFeedback('Could not copy automatically. Please use Download Word (.docx).');
  }

  async function handleCopyRawBamini() {
    if (!outputText) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(outputText);
        markCopied('raw');
        return;
      }
    } catch {
      // Fall through to textarea copy fallback
    }

    try {
      const ta = document.createElement('textarea');
      ta.value = outputText;
      ta.style.position = 'fixed';
      ta.style.left = '-99999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) {
        markCopied('raw');
        return;
      }
    } catch {
      // Ignore
    }
    showTemporaryFeedback('Could not copy raw Bamini text automatically.');
  }

  function handleDownloadDocx() {
    if (!outputText || !conversionResult?.segments?.length) return;
    const blob = buildBaminiDocxBlob(conversionResult.segments);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bamini-converted.docx';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function requestClear(mode) {
    if (!inputText && !outputText) return;
    if (isLargeInput) {
      setConfirmClearMode(mode);
      return;
    }
    executeClear(mode);
  }

  function executeClear(mode) {
    if (mode === 'input') {
      setInputText('');
      if (!outputText) {
        setConversionResult(null);
      }
    } else {
      setInputText('');
      setOutputText('');
      setConversionResult(null);
    }
    setConfirmClearMode(null);
    setClipboardFeedback('');
  }

  function handleInputKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      runConversion(inputText);
    }
  }

  const outputStatusPill = conversionResult ? (
    conversionResult.isValid ? (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
        Verified
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-600" aria-hidden="true" />
        Check warnings
      </span>
    )
  ) : (
    <span className="text-xs text-slate-400">Ready</span>
  );

  const previewBody =
    outputView === 'preview' ? (
      <div className="flex min-h-[320px] max-h-[480px] flex-col bg-white sm:min-h-[390px]">
        <div className="border-b border-slate-100 bg-teal-50/70 px-4 py-2 text-xs text-teal-900 sm:px-5">
          {hasLocalBamini ? (
            <span>
              <strong>Live Word Output Preview</strong> (converted Tamil in{' '}
              <strong>Bamini.ttf</strong> + literal special characters, English &amp; numbers in{' '}
              <strong>Nirmala UI</strong>).
            </span>
          ) : (
            <span>
              <strong>Mixed-Font Bamini Preview</strong> (converted Bamini codes rendered with{' '}
              <strong>Bamini</strong> font + special characters in <strong>Nirmala UI</strong>).
              Install <strong>Bamini.ttf</strong> on your computer to view Tamil glyphs here, or
              click <strong>COPY FOR WORD</strong> / <strong>Download Word (.docx)</strong>.
            </span>
          )}
        </div>
        <div className="flex-1 overflow-y-auto whitespace-pre-wrap break-words p-4 text-[16px] leading-relaxed text-slate-900 sm:p-5">
          {outputText && conversionResult?.segments?.length ? (
            conversionResult.segments.map((seg, idx) => {
              if (seg.underlineBlankLength) {
                return (
                  <span
                    key={idx}
                    className="inline-block border-b-2 border-slate-700 align-baseline"
                    style={{ width: `${Math.max(2, seg.underlineBlankLength * 0.55)}em` }}
                    aria-label="blank line"
                  >
                    &nbsp;
                  </span>
                );
              }
              const boldClass = seg.bold ? 'font-bold' : '';
              return seg.fontType === 'bamini' ? (
                <span
                  key={idx}
                  className={boldClass}
                  style={{ fontFamily: "'Bamini', 'BaminiLocal', 'Bamini Plain', serif" }}
                >
                  {seg.text}
                </span>
              ) : (
                <span
                  key={idx}
                  title="Special character / English / number preserved verbatim in Nirmala UI"
                  className={`rounded bg-sky-50/70 px-0.5 text-slate-900 ring-1 ring-sky-200/70 ${boldClass}`}
                  style={{ fontFamily: "'Nirmala UI', 'Segoe UI', system-ui, sans-serif" }}
                >
                  {seg.text}
                </span>
              );
            })
          ) : (
            <span className="text-[15px] text-slate-400">
              Converted mixed-font Word preview (Bamini + Nirmala UI) will appear here...
            </span>
          )}
        </div>
      </div>
    ) : null;

  const primaryButtons = (
    <>
      <button
        type="button"
        onClick={() => runConversion(inputText)}
        disabled={isConverting}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
      >
        <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
        <span>{isConverting ? 'Converting...' : 'Convert to Bamini'}</span>
      </button>

      <button
        type="button"
        onClick={() => requestClear('all')}
        disabled={!inputText && !outputText}
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
      >
        <RotateCcw className="h-4 w-4 text-slate-500" aria-hidden="true" />
        <span>Clear All</span>
      </button>
    </>
  );

  return (
    <section
      id="converter"
      className="mx-auto w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
    >
      {/* Top Controls & Options Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {primaryButtons}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50">
            <input
              type="checkbox"
              checked={wordSafeMode}
              onChange={(e) => {
                const next = e.target.checked;
                setWordSafeMode(next);
                if (conversionResult && inputText.trim()) {
                  runConversion(inputText, next);
                }
              }}
              className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            <span>Word-Safe Blanks &amp; Cleanup (___, **, #)</span>
          </label>

          <span className="hidden text-xs text-slate-400 sm:inline">
            Shortcut: <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[11px] text-slate-600">Ctrl</kbd> +{' '}
            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[11px] text-slate-600">Enter</kbd> to convert
          </span>
        </div>
      </div>

      {/* Side-by-Side Workspace Panels */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* LEFT PANEL: Tamil Unicode Input */}
        <TextEditor
          id="tamil-unicode-input"
          title="Tamil Unicode Input"
          subtitle="Paste or type Tamil Unicode text (supports multi-page legal documents)"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder="இங்கே உங்கள் தமிழ் உரையை உள்ளிடவும் அல்லது ஒட்டவும்..."
          metrics={inputMetrics}
          actions={
            <>
              <button
                type="button"
                onClick={handlePaste}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-100"
              >
                <ClipboardPaste className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Paste</span>
              </button>
              <button
                type="button"
                onClick={() => requestClear('input')}
                disabled={!inputText}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Eraser className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </>
          }
        />

        {/* RIGHT PANEL: Bamini Converted Output */}
        <TextEditor
          id="bamini-converted-output"
          title="Bamini Converted Output"
          subtitle="Mixed-font formatting: Bamini for Tamil + Nirmala UI for special characters, English & numbers"
          value={outputText}
          readOnly
          monospace
          placeholder="Converted Bamini text will appear here..."
          metrics={{ characters: outputMetrics.characters, words: outputMetrics.words }}
          statusPill={outputStatusPill}
          customBody={previewBody}
          actions={
            <>
              <div
                className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs"
                role="group"
                aria-label="Output view mode"
              >
                <button
                  type="button"
                  onClick={() => setOutputView('preview')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                    outputView === 'preview'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  <span>Tamil Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOutputView('codes')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                    outputView === 'codes'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileCode2 className="h-3 w-3" aria-hidden="true" />
                  <span>Bamini Codes</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyForWord}
                disabled={!outputText}
                title="Copy rich HTML + plain text for Microsoft Word (Bamini for Tamil, Nirmala UI for special characters & English)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {copiedMode === 'word' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                    <span>Copied for Word!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                    <span>COPY FOR WORD</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyRawBamini}
                disabled={!outputText}
                title="Copy plain legacy Bamini encoded text only"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {copiedMode === 'raw' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Copied Raw!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <span>COPY RAW BAMINI</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadDocx}
                disabled={!outputText}
                title="Download Microsoft Word (.docx) with Bamini on Tamil and Nirmala UI on special characters & English"
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 shadow-2xs transition-colors hover:border-teal-300 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Download Word (.docx)</span>
              </button>
            </>
          }
        />
      </div>

      {/* Clipboard Feedback Notice */}
      {clipboardFeedback && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900"
        >
          {clipboardFeedback}
        </div>
      )}

      {/* Bottom Conversion Controls */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        {primaryButtons}
      </div>

      {/* Clear Confirmation Dialog for Large Documents */}
      {confirmClearMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3
                  id="clear-dialog-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Clear large document?
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  You currently have{' '}
                  <strong className="font-semibold text-slate-900">
                    {inputMetrics.characters.toLocaleString()} characters
                  </strong>{' '}
                  in the editor. Are you sure you want to clear{' '}
                  {confirmClearMode === 'all'
                    ? 'both the input and converted output panels'
                    : 'the input panel'}
                  ?
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClearMode(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeClear(confirmClearMode)}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Yes, Clear
              </button>
            </div>
          </div>
        </div>
      )}

    </section>
  );
}
