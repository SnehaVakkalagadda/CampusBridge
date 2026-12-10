import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';

export function PriorityBadge({ priority }) {
  const styles = {
    Urgent: 'bg-rose-50 text-rose-700 border-rose-200',
    High: 'bg-amber-50 text-amber-700 border-amber-200',
    Normal: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[priority] || styles.Normal
      }`}
    >
      {priority === 'Urgent' && <AlertTriangle className="h-3 w-3" />}
      {priority} Priority
    </span>
  );
}

export function StatusBadge({ status }) {
  const map = {
    received: { label: 'Received', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
    assigned: { label: 'Assigned', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
    in_progress: { label: 'In Progress', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    resolved: { label: 'Resolved', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    requested: { label: 'Requested', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    in_review: { label: 'In Review', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
    fulfilled: { label: 'Fulfilled', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    available: { label: 'Available', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
    confirmed: { label: 'Confirmed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    completed: { label: 'Completed', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  };
  const info = map[status] || { label: status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${info.cls}`}>
      {status === 'resolved' || status === 'fulfilled' || status === 'confirmed' ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : (
        <Clock className="h-3 w-3" />
      )}
      {info.label}
    </span>
  );
}

export function TriageLevelBadge({ level }) {
  const map = {
    1: { label: 'Level 1 · Self-Service', cls: 'bg-teal-50 text-teal-800 border-teal-200', icon: Sparkles },
    2: { label: 'Level 2 · Peer Support', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200', icon: Users },
    3: { label: 'Level 3 · Official Dept', cls: 'bg-sky-50 text-sky-800 border-sky-200', icon: ShieldCheck },
    4: { label: 'Level 4 · Professional / Urgent', cls: 'bg-rose-50 text-rose-800 border-rose-200', icon: Lock },
  };
  const cfg = map[level] || map[3];
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      <Icon className="h-3 w-3" />
      {cfg.label}
    </span>
  );
}
