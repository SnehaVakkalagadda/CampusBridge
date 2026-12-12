import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';

export default function QuickExitButton({ className = '' }) {
  const navigate = useNavigate();

  const handleQuickExit = () => {
    navigate('/neutral-exit', { replace: true });
  };

  return (
    <button
      type="button"
      onClick={handleQuickExit}
      aria-label="Quick Exit to a neutral academic calendar page"
      title="Quick Exit — leaves this support screen immediately"
      className={`inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-sm transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${className}`}
    >
      <LogOut className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
      <span>Quick Exit</span>
    </button>
  );
}
