export default function TextEditor({
  id,
  title,
  subtitle,
  value,
  onChange,
  placeholder,
  readOnly = false,
  actions,
  metrics,
  statusPill = null,
  monospace = false,
  onKeyDown,
  customBody = null,
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow focus-within:border-teal-600/60 focus-within:ring-2 focus-within:ring-teal-600/10">
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <label
            htmlFor={id}
            className="block text-sm font-semibold text-slate-900 sm:text-base"
          >
            {title}
          </label>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>

      {/* Textarea / Custom Preview Surface */}
      <div className="relative flex-1 bg-white">
        {customBody ? (
          customBody
        ) : (
          <textarea
            id={id}
            value={value}
            onChange={onChange}
            onKeyDown={onKeyDown}
            readOnly={readOnly}
            placeholder={placeholder}
            spellCheck={false}
            aria-readonly={readOnly}
            className={`block min-h-[320px] w-full resize-y border-0 bg-transparent p-4 text-[15px] leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none sm:min-h-[390px] sm:p-5 ${
              monospace ? 'font-mono text-[14px]' : ''
            } ${readOnly ? 'cursor-text bg-slate-50/30' : ''}`}
          />
        )}
      </div>

      {/* Panel Footer Metrics */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs text-slate-600 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Characters:{' '}
            <strong className="font-semibold text-slate-900 tabular-nums">
              {metrics.characters.toLocaleString()}
            </strong>
          </span>
          <span>
            Words:{' '}
            <strong className="font-semibold text-slate-900 tabular-nums">
              {metrics.words.toLocaleString()}
            </strong>
          </span>
          {typeof metrics.lines === 'number' && (
            <span>
              Lines:{' '}
              <strong className="font-semibold text-slate-900 tabular-nums">
                {metrics.lines.toLocaleString()}
              </strong>
            </span>
          )}
        </div>

        {statusPill && <div>{statusPill}</div>}
      </div>
    </div>
  );
}
