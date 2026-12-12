import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';

export function PriorityBadge({ priority }) {
  const styles = {
    Urgent: 'bg-rose-50 text-rose-800 border-rose-300',
    High: 'bg-amber-50 text-amber-800 border-amber-300',
    Normal: 'bg-slate-100 text-slate-800 border-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[priority] || styles.Normal
      }`}
    >
      {priority === 'Urgent' ? (
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Clock className="h-3 w-3" aria-hidden="true" />
      )}
      {priority} Priority
    </span>
  );
}

export function StatusBadge({ status }) {
  const map = {
    received: { label: 'Received', cls: 'bg-slate-100 text-slate-800 border-slate-300' },
    assigned: { label: 'Matched', cls: 'bg-sky-50 text-sky-800 border-sky-300' },
    in_progress: { label: "Someone's been in touch", cls: 'bg-amber-50 text-amber-800 border-amber-300' },
    resolved: { label: 'Resolved', cls: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
    requested: { label: 'Requested', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
    in_review: { label: 'In Review', cls: 'bg-sky-50 text-sky-800 border-sky-300' },
    fulfilled: { label: 'Fulfilled', cls: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
    available: { label: 'Available', cls: 'bg-teal-50 text-teal-800 border-teal-300' },
    confirmed: { label: 'Confirmed', cls: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
    completed: { label: 'Completed', cls: 'bg-slate-100 text-slate-800 border-slate-300' },
  };
  const info = map[status] || { label: status, cls: 'bg-slate-100 text-slate-800 border-slate-300' };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${info.cls}`}>
      {status === 'resolved' || status === 'fulfilled' || status === 'confirmed' ? (
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Clock className="h-3 w-3" aria-hidden="true" />
      )}
      {info.label}
    </span>
  );
}

export function TriageLevelBadge({ level }) {
  const map = {
    1: { label: 'Self-Help & Verified Info', cls: 'bg-teal-50 text-teal-800 border-teal-300', icon: Sparkles },
    2: { label: 'Peer & Mentor Support', cls: 'bg-indigo-50 text-indigo-800 border-indigo-300', icon: Users },
    3: { label: 'Guided Office Support', cls: 'bg-sky-50 text-sky-800 border-sky-300', icon: ShieldCheck },
    4: { label: 'Confidential & Same-Day Care', cls: 'bg-rose-50 text-rose-800 border-rose-300', icon: HeartHandshake },
  };
  const cfg = map[level] || map[3];
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {cfg.label}
    </span>
  );
}
