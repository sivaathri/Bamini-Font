import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export default function ConversionStatus({ result, isStale, onCleanTemplate }) {
  if (!result) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-slate-800">Conversion Status</h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Enter or paste Tamil Unicode text on the left and click{' '}
              <span className="font-medium text-slate-700">Convert to Bamini</span> to run
              conversion and encoding validation.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isSuccess = result.isValid;
  const hasUnsupported = result.unsupportedCharacters.length > 0;
  const hasWarnings = result.warnings.length > 0;
  const hasErrors = result.errors.length > 0;

  return (
    <section
      aria-live="polite"
      className={`rounded-2xl border bg-white p-4 shadow-xs sm:p-5 ${
        isSuccess
          ? 'border-emerald-200'
          : 'border-amber-300'
      }`}
    >
      {/* Top Status Banner */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          {isSuccess ? (
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
              aria-hidden="true"
            />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={`text-sm font-semibold sm:text-base ${
                  isSuccess ? 'text-emerald-900' : 'text-amber-900'
                }`}
              >
                {result.summary}
              </h3>
              {isStale && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                  Input modified — convert again to update
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {result.roundTripVerified
                ? 'Round-trip Unicode → Bamini → Unicode validation passed for all converted Tamil sequences.'
                : 'Encoding validation detected issues that require attention before copying into Microsoft Word.'}
            </p>
          </div>
        </div>

        {/* Input / Output Character Counts */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <span className="text-slate-500">Total input characters: </span>
            <strong className="font-semibold text-slate-900 tabular-nums">
              {result.inputCharCount.toLocaleString()}
            </strong>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <span className="text-slate-500">Total output characters: </span>
            <strong className="font-semibold text-slate-900 tabular-nums">
              {result.outputCharCount.toLocaleString()}
            </strong>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <span className="text-slate-500">Unsupported characters: </span>
            <strong
              className={`font-semibold tabular-nums ${
                hasUnsupported ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {result.unsupportedCharacters.reduce((sum, u) => sum + u.count, 0)}
            </strong>
          </div>
        </div>
      </div>

      {/* Errors / Unsupported Characters Detail */}
      {(hasErrors || hasUnsupported) && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-900 sm:text-sm">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>Validation &amp; Unsupported Character Report</span>
          </div>
          {hasErrors && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-red-800 sm:text-sm">
              {result.errors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          )}

          {hasUnsupported && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-red-200 text-red-900">
                    <th className="py-1.5 pr-3 font-semibold">Character</th>
                    <th className="py-1.5 pr-3 font-semibold">Code Point</th>
                    <th className="py-1.5 pr-3 font-semibold">Count</th>
                    <th className="py-1.5 font-semibold">Details (Preserved Visibly)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-red-200/70">
                  {result.unsupportedCharacters.map((item) => (
                    <tr key={item.codePoint}>
                      <td className="py-1.5 pr-3 font-mono text-sm font-semibold text-red-950">
                        {item.char}
                      </td>
                      <td className="py-1.5 pr-3 font-mono text-red-800">{item.codePoint}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{item.count}</td>
                      <td className="py-1.5 text-red-800">{item.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Non-blocking Warnings & Word Compatibility Notes */}
      {hasWarnings && (
        <div className="mt-3.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950 sm:text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>Conversion Warnings &amp; Word Compatibility Notes</span>
            </div>

            {result.hasTemplateArtifacts && onCleanTemplate && (
              <button
                type="button"
                onClick={onCleanTemplate}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 shadow-2xs transition-colors hover:bg-amber-100"
              >
                Clean # &amp; ___ blanks for plain Word paste
              </button>
            )}
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-900 sm:text-sm">
            {result.warnings.map((warn, idx) => (
              <li key={idx}>{warn}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
