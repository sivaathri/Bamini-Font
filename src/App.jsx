import { CheckCircle2, Lock, Sparkles } from 'lucide-react';
import Header from './components/Header.jsx';
import Hero from './components/Hero.jsx';
import Converter from './components/Converter.jsx';
import HowToUse from './components/HowToUse.jsx';
import Footer from './components/Footer.jsx';

const HIGHLIGHTS = [
  {
    icon: CheckCircle2,
    title: 'Font-Verified Bamini Mapping',
    description:
      'Every Tamil vowel, consonant, pulli, Grantha letter (ஜ, ஷ, ஸ, ஹ, க்ஷ), ஸ்ரீ, and special ligature (கூ, சூ, டூ, மூ, ரூ, ழூ, டி, டீ) is verified directly against Bamini TrueType glyphs.',
  },
  {
    icon: Sparkles,
    title: 'Structure & Mixed-Text Safe',
    description:
      'Preserves paragraph breaks, tabs, numbered clauses, bullets, numbers, dates, and English words verbatim, with NFC normalization and round-trip integrity checks.',
  },
  {
    icon: Lock,
    title: 'Private & Instant Locally',
    description:
      'Runs completely inside your browser with zero external server requests, keeping sensitive legal agreements, deeds, and official drafts strictly on your device.',
  },
];

export default function App() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header />

      <main className="flex-1">
        <Hero />
        <Converter />
      

      
      
      </main>

    
    </div>
  );
}
