import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BarChart3, CheckCircle2, EyeOff, HeartHandshake, Lock, MessageSquareHeart, Star, TimerReset } from 'lucide-react';
import { api } from '../api/client';
import { PriorityBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const PIE_COLORS = ['#0D9488', '#D97706', '#E11D48'];

export default function AdminAnalyticsPage() {
  const { user, showToast } = useAuth();
  const isCounsellor = user?.role === 'counsellor';
  const [data, setData] = useState(null);
  const [mhInsights, setMhInsights] = useState(null);
  const [experiences, setExperiences] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    try {
      const [analytics, exps, counsellorData] = await Promise.all([
        api.getAnalytics(),
        api.getAllExperiences(),
        isCounsellor ? api.getCounsellorInsights() : Promise.resolve(null),
      ]);
      setData(analytics);
      setExperiences(exps);
      setMhInsights(counsellorData);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [user?.role]);

  const handleModerate = async (id, approve) => {
    try {
      await api.moderateExperience(id, approve);
      await loadAll();
      showToast(approve ? 'Experience approved for Student Voices.' : 'Experience hidden.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRunEscalationSweep = async () => {
    try {
      const res = await api.runEscalationCheck();
      await loadAll();
      showToast(
        res.escalated_count > 0
          ? `Escalated ${res.escalated_count} overdue ticket(s): ${res.escalated_tickets.join(', ')}`
          : 'All open tickets are currently within SLA.'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) {
    return <div className="h-64 rounded-2xl bg-slate-200/70 animate-pulse" />;
  }

  // COUNSELLOR-SPECIFIC MENTAL HEALTH INSIGHTS & MODERATION
  if (isCounsellor && mhInsights) {
    const ms = mhInsights.summary;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Student Mental Health Insights &amp; Moderation
          </h1>
          <p className="text-sm text-slate-600">
            Confidential counselling trends, student presenting concerns, risk tracking, and wellbeing story moderation.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card p-4">
            <div className="text-xs font-semibold text-slate-500">Students Supported</div>
            <div className="mt-1 text-2xl font-extrabold text-navy-900">{ms.active_students_supported}</div>
            <div className="mt-1 text-[11px] text-teal-700 font-semibold">
              {ms.total_sessions_logged} logged session(s)
            </div>
          </div>
          <div className="glass-card p-4">
            <div className="text-xs font-semibold text-slate-500">Pending / Confirmed Slots</div>
            <div className="mt-1 text-2xl font-extrabold text-teal-700">{ms.pending_or_confirmed_slots}</div>
            <div className="mt-1 text-[11px] text-slate-500">{ms.available_slots} open slot(s) left</div>
          </div>
          <div className="glass-card p-4">
            <div className="text-xs font-semibold text-slate-500">Mental Health Tickets</div>
            <div className="mt-1 text-2xl font-extrabold text-navy-900">{ms.mental_health_tickets}</div>
            <div className="mt-1 text-[11px] text-slate-500">Strictly confidential queue</div>
          </div>
          <div className="glass-card p-4">
            <div className="text-xs font-semibold text-slate-500">High-Risk Follow-ups</div>
            <div className="mt-1 text-2xl font-extrabold text-rose-600">{ms.high_risk_cases}</div>
            <div className="mt-1 text-[11px] text-slate-500">Requires priority check-in</div>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <HeartHandshake className="h-4 w-4 text-teal-600" />
              Presenting Concerns (Why Students Seek Counselling)
            </div>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mhInsights.concerns_breakdown} margin={{ top: 10, right: 10, left: -15, bottom: 15 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="reason" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0D9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Lock className="h-4 w-4 text-rose-600" />
              Session Risk Distribution &amp; Mode Preference
            </div>
            <div className="grid sm:grid-cols-2 gap-3 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mhInsights.risk_distribution} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="level" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0F2942" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={mhInsights.mode_preference}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={60}
                    label
                  >
                    {mhInsights.mode_preference.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Experience Moderation */}
        <section className="glass-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="h-5 w-5 text-teal-600" />
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Anonymous Student Voices Moderation
              </h2>
              <p className="text-xs text-slate-500">
                Review non-identifying student stories before displaying them publicly to encourage help-seeking.
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {experiences.map((exp) => (
              <div
                key={exp.id}
                className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-teal-700">{exp.category_label}</span>
                  <p className="text-xs text-slate-700 leading-relaxed">“{exp.story}”</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {exp.is_approved ? (
                    <button onClick={() => handleModerate(exp.id, false)} className="btn-secondary text-xs py-1.5">
                      <EyeOff className="h-3.5 w-3.5" />
                      Hide
                    </button>
                  ) : (
                    <button onClick={() => handleModerate(exp.id, true)} className="btn-primary text-xs py-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="glass-card p-8 text-center text-sm text-slate-500">
        Analytics unavailable for this role.
      </div>
    );
  }

  const s = data.summary;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900">
          Campus Support Insights &amp; Moderation
        </h1>
        <p className="text-sm text-slate-600">
          Aggregated query demand, feedback loops, and privacy-protected wellbeing capacity insights.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="glass-card p-4">
          <div className="text-xs font-semibold text-slate-500">Total Routed Queries</div>
          <div className="mt-1 text-2xl font-extrabold text-navy-900">{s.total_queries}</div>
          <div className="mt-1 text-[11px] text-teal-700 font-semibold">
            {s.resolved_queries} resolved · {s.anonymous_rate}% asked privately
          </div>
        </div>
        <div className="glass-card p-4 border-rose-200 bg-rose-50/40">
          <div className="text-xs font-semibold text-rose-700">Auto-Escalated (SLA)</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-700">{s.escalated_queries || 0}</div>
          <div className="mt-1 text-[11px] text-rose-600 font-semibold">Ignored past response SLA</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-xs font-semibold text-slate-500">Avg Helpfulness Rating</div>
          <div className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-navy-900">
            {s.avg_feedback_rating || '—'}
            <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{s.total_feedback} feedback response(s)</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-xs font-semibold text-slate-500">Open Material Requests</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700">{s.open_material_requests}</div>
          <div className="mt-1 text-[11px] text-slate-500">{s.total_resources} verified resources live</div>
        </div>
        <div className="glass-card p-4">
          <div className="text-xs font-semibold text-slate-500">Community FAQs</div>
          <div className="mt-1 text-2xl font-extrabold text-teal-700">{s.faq_count}</div>
          <div className="mt-1 text-[11px] text-slate-500">{s.reported_posts} flagged post(s)</div>
        </div>
      </div>

      {/* Dean Panel: Where students get stuck */}
      {data.stuck_metrics && (
        <section className="glass-card p-5 sm:p-6 space-y-4 border-amber-200 bg-amber-50/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-navy-900">
                Where students get stuck
              </h2>
              <p className="text-xs text-slate-600">
                {data.stuck_metrics.label || 'Last 30 days (demo data)'} · Most requests are answered on time, while misses and loops cluster in a few offices. Any count under 5 is suppressed for student privacy.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">Average redirects per request</div>
              <div className="mt-1 text-2xl font-extrabold text-navy-900">
                {data.stuck_metrics.total_suppressed
                  ? '< 5 (suppressed)'
                  : data.stuck_metrics.avg_redirect_count}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Measures how often students are passed between offices
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-500">Transferred more than once</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-800">
                {data.stuck_metrics.multi_transfer_suppressed
                  ? '< 5 (suppressed)'
                  : `${data.stuck_metrics.multi_transfer_count} (${data.stuck_metrics.multi_transfer_share_pct}%)`}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {data.stuck_metrics.multi_transfer_suppressed
                  ? 'Count under 5 suppressed'
                  : 'Mostly attendance condonation bounced across offices'}
              </div>
            </div>
          </div>

          {data.stuck_metrics.most_common_handoff_loop && (
            <div className="rounded-xl border border-indigo-200 bg-white px-4 py-3 text-xs text-navy-900">
              <span className="font-bold">Most common handoff loop:</span>{' '}
              <span className="font-extrabold text-indigo-800">
                {data.stuck_metrics.most_common_handoff_loop.display}
              </span>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Top 3 offices by missed first-contact promises
            </div>
            {data.stuck_metrics.top_missed_offices?.length === 0 ? (
              <p className="text-xs text-emerald-700 font-semibold">No missed first-contact promises recorded.</p>
            ) : (
              <div className="grid sm:grid-cols-3 gap-3">
                {data.stuck_metrics.top_missed_offices.map((off, idx) => (
                  <div key={off.office_name} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="text-[11px] font-bold text-slate-500">#{idx + 1} Office</div>
                    <div className="font-extrabold text-navy-900 mt-0.5">{off.office_name}</div>
                    <div className="mt-1 font-bold text-rose-700">
                      Missed promises: {off.display_count}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Auto-Escalation & Ignored Tickets Monitor */}
      <section className="glass-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-rose-600" />
            <div>
              <h2 className="text-base font-bold text-navy-900">
                SLA Auto-Escalation Monitor (Ignored Tickets)
              </h2>
              <p className="text-xs text-slate-500">
                Tickets without an official reply past SLA (4h Urgent · 24h High · 48h Normal) automatically escalate to Dean Admin &amp; notify the student.
              </p>
            </div>
          </div>
          <button onClick={handleRunEscalationSweep} className="btn-navy text-xs shrink-0">
            <TimerReset className="h-4 w-4" />
            Run Escalation Sweep
          </button>
        </div>

        {data.escalated_tickets?.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-emerald-700 font-semibold">
            No overdue unresponded tickets at the moment.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {data.escalated_tickets.map((t) => (
              <div key={t.id} className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-rose-700">{t.ticket_code}</span>
                  <PriorityBadge priority={t.priority} />
                </div>
                <div className="text-sm font-bold text-navy-900">{t.title}</div>
                <div className="text-xs text-slate-600">
                  {t.department} · Open {t.hours_open}h
                </div>
                <p className="text-[11px] font-medium text-rose-800">{t.escalation_reason}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Charts Grid */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
            <BarChart3 className="h-4 w-4 text-teal-600" />
            Queries by Support Category
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.queries_by_category} margin={{ top: 10, right: 10, left: -15, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0D9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
            <Lock className="h-4 w-4 text-rose-600" />
            Aggregated Counselling Capacity vs. Demand (Privacy-Protected)
          </div>
          <p className="text-xs text-slate-500">
            Helps review staffing &amp; service hours without exposing personal counselling details.
          </p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.wellbeing_capacity} margin={{ top: 10, right: 10, left: -15, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="service" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="available" name="Open Slots" fill="#0D9488" radius={[6, 6, 0, 0]} />
                <Bar dataKey="booked_or_done" name="Requested / Booked" fill="#0F2942" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-5 space-y-3">
          <div className="text-sm font-bold text-navy-900">Ticket Status Pipeline</div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.queries_by_status} margin={{ top: 10, right: 10, left: -15, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="status" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#1E4D7B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-5 space-y-3">
          <div className="text-sm font-bold text-navy-900">Resolution Feedback Breakdown</div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.feedback_breakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                  label
                >
                  {data.feedback_breakdown.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Anonymous Experience Moderation */}
      <section className="glass-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <MessageSquareHeart className="h-5 w-5 text-teal-600" />
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Anonymous Experience Moderation Queue
            </h2>
            <p className="text-xs text-slate-500">
              Approve or hide consented anonymous Student Voices before public display.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {experiences.map((exp) => (
            <div
              key={exp.id}
              className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-teal-700">{exp.category_label}</span>
                <p className="text-xs text-slate-700 leading-relaxed">“{exp.story}”</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {exp.is_approved ? (
                  <button
                    onClick={() => handleModerate(exp.id, false)}
                    className="btn-secondary text-xs py-1.5"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    Hide
                  </button>
                ) : (
                  <button
                    onClick={() => handleModerate(exp.id, true)}
                    className="btn-primary text-xs py-1.5"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
