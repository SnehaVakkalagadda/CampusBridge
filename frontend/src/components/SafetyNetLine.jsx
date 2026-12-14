import React from 'react';
import { PhoneCall } from 'lucide-react';

export default function SafetyNetLine({ className = '' }) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2 ${className}`}
    >
      <span>Not safe right now? Call Tele-MANAS 14416 (24/7, free)</span>
      <a
        href="tel:14416"
        aria-label="Call Tele-MANAS 14416 (24/7, free)"
        className="inline-flex items-center gap-1.5 font-bold text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
      >
        <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
        Call 14416
      </a>
    </div>
  );
}
