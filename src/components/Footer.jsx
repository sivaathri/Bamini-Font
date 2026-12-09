import { Languages } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5 text-slate-800">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
            <Languages className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Tamil Bamini Converter
            </p>
            <p className="text-xs text-slate-500">
              100% client-side Unicode to Bamini conversion — your documents stay in your browser.
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600" aria-label="Footer">
          <a href="#home" className="hover:text-teal-700">
            Home
          </a>
          <a href="#converter" className="hover:text-teal-700">
            Converter
          </a>
          <a href="#how-to-use" className="hover:text-teal-700">
            How to Use
          </a>
          <a href="#about" className="hover:text-teal-700">
            About
          </a>
        </nav>
      </div>
    </footer>
  );
}
