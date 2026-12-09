import { AlertTriangle, FileCheck2 } from 'lucide-react';

const WORD_STEPS = [
  'Paste your Tamil Unicode text into the converter.',
  'Click Convert to Bamini.',
  'Copy the converted output.',
  'Open Microsoft Word.',
  'Paste the converted output.',
  'Select the pasted text.',
  'Choose Bamini from the font dropdown.',
  'Adjust font size, paragraph alignment and spacing.',
];

export default function HowToUse() {
  return (
    <section
      id="how-to-use"
      className="border-t border-slate-200 bg-white px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
    >
      <div className="mx-auto max-w-6xl">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700">
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            <span>Microsoft Word Workflow</span>
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            How to use Bamini text in Microsoft Word
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
            Follow these steps to format agreements, letters, and official Tamil documents
            using the legacy Bamini font in Microsoft Word.
          </p>
        </div>

        {/* Font Prerequisite Warning */}
        <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-amber-950">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <p className="text-sm font-medium leading-relaxed">
            Install the Bamini TrueType font on your computer before using Bamini text in
            Microsoft Word.
          </p>
        </div>

        {/* 8-Step Grid */}
        <ol className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORD_STEPS.map((description, index) => (
            <li
              key={index}
              className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-teal-200 hover:bg-white"
            >
              <span className="inline-flex h-7 w-fit items-center rounded-lg bg-teal-700 px-2.5 text-xs font-semibold text-white">
                Step {index + 1}
              </span>
              <p className="mt-3 text-sm font-medium leading-relaxed text-slate-800">
                {description}
              </p>
            </li>
          ))}
        </ol>

        <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
          <strong className="font-semibold text-slate-800">Mixed Tamil &amp; English tip:</strong>{' '}
          Click <strong className="font-semibold text-slate-800">Download Word (.docx)</strong> to
          open your document directly in Microsoft Word with <strong className="font-semibold text-slate-800">Bamini</strong> applied
          to Tamil text and <strong className="font-semibold text-slate-800">Times New Roman</strong> kept on English words and special symbols.
        </p>
      </div>
    </section>
  );
}
