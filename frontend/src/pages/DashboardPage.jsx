import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CalendarDays,
  FilePlus2,
  FileText,
  HeartHandshake,
  Inbox,
  MapPin,
  Megaphone,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user, notifications } = useAuth();
  const navigate = useNavigate();
  const [quickPrompt, setQuickPrompt] = useState('');
  const [infoSearch, setInfoSearch] = useState('');
  const [queries, setQueries] = useState([]);
  const [taggedPosts, setTaggedPosts] = useState([]);
  const [materialRequests, setMaterialRequests] = useState([]);
  const [events, setEvents] = useState([]);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);

  const role = user?.role || 'student';
  const deptCode = user?.department_code;
  const isAccounts = role === 'staff' && deptCode === 'ACCOUNTS';
  const isHostel = role === 'staff' && deptCode === 'HOSTEL';
  const isIcc = role === 'staff' && deptCode === 'ANTI_RAGGING';
  const isNavigator = role === 'staff' && deptCode === 'STUDENT_SUPPORT';
  const isAcademicStaff =
    (role === 'staff' && !['ACCOUNTS', 'HOSTEL', 'ANTI_RAGGING', 'STUDENT_SUPPORT'].includes(deptCode)) ||
    role === 'admin';
  const isStudentOrMentor = role === 'student' || role === 'mentor';
  const isStaffOps = ['staff', 'counsellor', 'admin'].includes(role);
  const isLeadCounsellor = role === 'counsellor' && Boolean(user?.is_lead_counsellor);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [myQ, staffQ, tagged, matReqs, circs, evs, kDocs] = await Promise.all([
          isStudentOrMentor ? api.getMyQueries() : Promise.resolve([]),
          isStaffOps ? api.getStaffInbox() : Promise.resolve([]),
          role === 'mentor' ? api.getPosts({ tagged_to_me: true }) : Promise.resolve([]),
          isAcademicStaff ? api.getMaterialRequests() : Promise.resolve([]),
          isAccounts ? api.getFeeCirculars() : Promise.resolve([]),
          api.getEvents(),
          isStudentOrMentor ? api.knowledgeDocs() : Promise.resolve([]),
        ]);
        if (!active) return;
        setQueries(isStudentOrMentor ? myQ : staffQ);
        setTaggedPosts(tagged);
        setMaterialRequests(matReqs.filter((m) => m.status !== 'fulfilled'));
        setEvents(evs.slice(0, 3));
        setDocs(isAccounts ? circs : kDocs);
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user, role, isStudentOrMentor, isStaffOps, isAcademicStaff, isAccounts]);

  const handleQuickAsk = (e) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    navigate('/get-support', { state: { initialText: quickPrompt.trim() } });
  };

  const filteredDocs = infoSearch.trim()
    ? docs.filter((d) =>
        `${d.title} ${d.keywords} ${d.summary}`.toLowerCase().includes(infoSearch.toLowerCase())
      )
    : [];

  // Faculty / Accounts / Staff / Counsellor / Admin Operations Dashboard
  if (isStaffOps) {
    const urgentCount = queries.filter((q) => q.priority === 'Urgent' || q.priority === 'High').length;
    const openCount = queries.filter((q) => q.status !== 'resolved').length;

    return (
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-900 via-navy-800 to-slate-800 p-6 sm:p-8 text-white shadow-card">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-teal-200">
              <Sparkles className="h-3.5 w-3.5 text-teal-300" />
              {user?.role_display} · {user?.department_name || 'Campus-wide'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome, {user?.full_name}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              {role === 'admin'
                ? 'Oversee campus-wide triage health, monitor escalated queues, moderate student voices, and run live Triage Test Bench audits.'
                : role === 'counsellor'
                ? 'Manage confidential counselling appointments, review mental-health and helper care handoffs, and maintain private continuity of care.'
                : isNavigator
                ? 'Connect directly with students unsure which office fits their needs and hand off approved summaries downstream without extra steps.'
                : isIcc
                ? 'Review confidential ragging, harassment, and campus safety conduct reports completely isolated from mentors and academic staff.'
                : isAccounts
                ? 'Respond privately to fee & scholarship handoffs, update official fee circulars, and broadcast scholarship alerts to students.'
                : isHostel
                ? 'Resolve hostel room, Wi-Fi, mess, and residential support handoffs for hostel residents.'
                : 'Respond to smart-routed department queries, upload or update requested study materials, and manage academic happenings.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/staff-dashboard" className="btn-primary">
                <Inbox className="h-4 w-4" aria-hidden="true" />
                {isAccounts
                  ? `Fee & Scholarship Inbox (${openCount} open)`
                  : isNavigator
                  ? `Navigator Handoff Inbox (${openCount} open)`
                  : isIcc
                  ? `Confidential ICC Inbox (${openCount} open)`
                  : `Open Handoff Inbox (${openCount} open)`}
              </Link>
              {role === 'admin' ? (
                <>
                  <Link to="/admin-analytics" className="btn-secondary text-navy-900">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Insights &amp; Moderation
                  </Link>
                  <Link to="/triage-lab" className="btn-secondary text-navy-900">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Triage Test Bench
                  </Link>
                  <Link to="/events" className="btn-secondary text-navy-900">
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    Manage Events
                  </Link>
                </>
              ) : role === 'counsellor' ? (
                <>
                  <Link to="/wellbeing" className="btn-secondary text-navy-900">
                    <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                    Counselling Slots &amp; Case Tracker
                  </Link>
                  {isLeadCounsellor && (
                    <Link to="/triage-lab" className="btn-secondary text-navy-900">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Triage Test Bench (Read-Only)
                    </Link>
                  )}
                </>
              ) : isAccounts ? (
                <Link to="/accounts-desk" className="btn-secondary text-navy-900">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Circulars &amp; Scholarship Alerts
                </Link>
              ) : isNavigator || isIcc ? null : (
                <>
                  {isAcademicStaff && (
                    <Link to="/resources" className="btn-secondary text-navy-900">
                      <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                      Manage Materials ({materialRequests.length} requested)
                    </Link>
                  )}
                  <Link to="/events" className="btn-secondary text-navy-900">
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    Manage Events
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Staff KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card p-4">
            <div className="text-xs font-semibold text-slate-500">
              {isAccounts ? 'Fee & Scholarship Queries' : 'Department Queue'}
            </div>
            <div className="mt-1 text-2xl font-extrabold text-navy-900">{queries.length}</div>
            <div className="text-[11px] text-slate-500 mt-1">{openCount} active / awaiting action</div>
          </div>
          <div className="glass-card p-4">
            <div className="text-xs font-semibold text-slate-500">High / Urgent Priority</div>
            <div className="mt-1 text-2xl font-extrabold text-rose-600">{urgentCount}</div>
            <div className="text-[11px] text-slate-500 mt-1">Prioritized at top of inbox</div>
          </div>
          {isAccounts ? (
            <div className="glass-card p-4">
              <div className="text-xs font-semibold text-slate-500">Active Fee Circulars</div>
              <div className="mt-1 text-2xl font-extrabold text-teal-700">{docs.length}</div>
              <div className="text-[11px] text-slate-500 mt-1">Powers student AI self-service</div>
            </div>
          ) : isAcademicStaff ? (
            <div className="glass-card p-4">
              <div className="text-xs font-semibold text-slate-500">Open Material Requests</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-600">{materialRequests.length}</div>
              <div className="text-[11px] text-slate-500 mt-1">Students waiting for uploads</div>
            </div>
          ) : (
            <div className="glass-card p-4">
              <div className="text-xs font-semibold text-slate-500">Privacy Boundary</div>
              <div className="mt-1 text-sm font-extrabold text-teal-700">Strictly Protected</div>
              <div className="text-[11px] text-slate-500 mt-1">Confidential queue isolation</div>
            </div>
          )}
          <div className="glass-card p-4">
            <div className="text-xs font-semibold text-slate-500">Unread Alerts</div>
            <div className="mt-1 text-2xl font-extrabold text-teal-700">
              {notifications.filter((n) => !n.is_read).length}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">New assignments &amp; updates</div>
          </div>
        </section>

        {/* Staff Queue & Quick Actions */}
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 glass-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-navy-900">
                {isAccounts ? 'Active Fee & Scholarship Tickets' : 'Priority Routing Queue'}
              </h2>
              <Link to="/staff-dashboard" className="text-xs font-bold text-teal-600 hover:underline">
                Manage all →
              </Link>
            </div>
            {loading ? (
              <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
            ) : queries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No routed queries in your queue right now.
              </div>
            ) : (
              <div className="space-y-3">
                {queries.slice(0, 4).map((q) => (
                  <Link
                    key={q.id}
                    to="/staff-dashboard"
                    className="block rounded-xl border border-slate-200 p-3.5 hover:border-teal-300 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-teal-700">{q.ticket_code}</span>
                      <div className="flex items-center gap-2">
                        <PriorityBadge priority={q.priority} />
                        <StatusBadge status={q.status} />
                      </div>
                    </div>
                    <div className="mt-1.5 text-sm font-bold text-navy-900">{q.title}</div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {q.is_identity_hidden_for_viewer ? 'Identity Protected' : q.student_display} ·{' '}
                      {q.responses?.length || 0} response(s)
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            {isAccounts && (
              <div className="glass-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-navy-900">Accounts &amp; Fees Desk</h2>
                  <Link to="/accounts-desk" className="text-xs font-bold text-teal-600 hover:underline">
                    Open Desk →
                  </Link>
                </div>
                <p className="text-xs text-slate-600">
                  Update fee deadlines, edit ePass reimbursement circulars, or broadcast scholarship application reminders directly to students.
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link to="/accounts-desk" className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 hover:border-teal-400">
                    <FileText className="h-5 w-5 text-teal-700 mb-1" />
                    <div className="text-xs font-bold text-navy-900">Fee Circulars</div>
                  </Link>
                  <Link to="/accounts-desk" className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 hover:border-amber-400">
                    <Megaphone className="h-5 w-5 text-amber-700 mb-1" />
                    <div className="text-xs font-bold text-navy-900">Send Alerts</div>
                  </Link>
                </div>
              </div>
            )}

            {isAcademicStaff && (
              <div className="glass-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-navy-900">Requested Documents</h2>
                  <Link to="/resources" className="text-xs font-bold text-teal-600 hover:underline">
                    Upload / Edit →
                  </Link>
                </div>
                {materialRequests.length === 0 ? (
                  <p className="text-xs text-slate-500">All student material requests are fulfilled.</p>
                ) : (
                  materialRequests.slice(0, 3).map((mr) => (
                    <Link
                      key={mr.id}
                      to="/resources"
                      className="block rounded-xl border border-amber-200/70 bg-amber-50/40 p-3"
                    >
                      <div className="text-xs font-bold text-navy-900">{mr.title}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {mr.department} · {mr.demand_count} student(s) waiting
                      </div>
                    </Link>
                  ))
                )}
              </div>
            )}

            <div className="glass-card p-5 space-y-3">
              <h2 className="text-base font-bold text-navy-900">Quick Tools</h2>
              <div className="grid grid-cols-2 gap-2.5">
                <Link to="/staff-dashboard" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300">
                  <Inbox className="h-5 w-5 text-teal-600 mb-1" />
                  <div className="text-xs font-bold text-navy-900">Routing Inbox</div>
                </Link>
                <Link to="/campus-map" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300">
                  <MapPin className="h-5 w-5 text-amber-600 mb-1" />
                  <div className="text-xs font-bold text-navy-900">Campus Map</div>
                </Link>
                {role !== 'counsellor' && !isAccounts && (
                  <Link to="/events" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300">
                    <CalendarDays className="h-5 w-5 text-emerald-600 mb-1" />
                    <div className="text-xs font-bold text-navy-900">Events &amp; Deadlines</div>
                  </Link>
                )}
                {isAccounts && (
                  <Link to="/accounts-desk" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300">
                    <FileText className="h-5 w-5 text-teal-600 mb-1" />
                    <div className="text-xs font-bold text-navy-900">Circulars &amp; Alerts</div>
                  </Link>
                )}
                {isAcademicStaff && (
                  <Link to="/resources" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300">
                    <BookOpen className="h-5 w-5 text-sky-600 mb-1" />
                    <div className="text-xs font-bold text-navy-900">Study Materials</div>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Student & Senior Mentor Dashboard (identical student view + Tagged Questions card for Mentors)
  return (
    <div className="space-y-6">
      {/* Welcoming Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-900 via-navy-800 to-teal-800 p-6 sm:p-8 text-white shadow-card">
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-teal-200 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-teal-300" />
            Welcome back, {user?.full_name} · {user?.role_display}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            What's on your mind? Ask without hesitation.
          </h1>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Describe any academic, fee, hostel, admin, or wellbeing question in everyday words.
            CampusBridge finds verified answers or connects you privately to the right support.
          </p>

          <form onSubmit={handleQuickAsk} className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <div className="relative flex-1">
              <label htmlFor="dashboard-quick-prompt" className="sr-only">
                Tell us what is going on
              </label>
              <Bot className="absolute left-3.5 top-3.5 h-5 w-5 text-teal-600" aria-hidden="true" />
              <input
                id="dashboard-quick-prompt"
                type="text"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder='Try: "My scholarship is delayed, hostel fees are due, and I have not slept well"'
                className="w-full rounded-xl bg-white pl-11 pr-4 py-3 text-sm text-navy-900 placeholder:text-slate-500 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-500 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Get Support Now
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <Link
              to="/support-navigator"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Talk to a person
            </Link>
          </form>
        </div>
      </section>

      {/* Mentor-Only Addition: Questions Tagged to You */}
      {role === 'mentor' && (
        <section className="glass-card border-indigo-200 bg-indigo-50/40 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-base font-bold text-navy-900">
                  Questions Tagged to You ({taggedPosts.length})
                </h2>
                <p className="text-xs text-slate-600">
                  Juniors and peers tagged you in Ask Seniors — reply with verified mentor guidance.
                </p>
              </div>
            </div>
            <Link to="/community?tab=tagged" className="btn-navy text-xs py-2">
              View &amp; Answer Tagged Questions →
            </Link>
          </div>
          {taggedPosts.length > 0 && (
            <div className="grid md:grid-cols-2 gap-3">
              {taggedPosts.slice(0, 2).map((p) => (
                <Link
                  key={p.id}
                  to="/community?tab=tagged"
                  className="rounded-xl border border-indigo-200 bg-white p-3.5 hover:border-indigo-400 transition"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-indigo-700">{p.category}</span>
                    <span className="text-slate-500">{p.comments?.length || 0} reply(s)</span>
                  </div>
                  <div className="mt-1 text-xs font-bold text-navy-900">{p.title}</div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Track 1 Stepped-Care Multi-Route Strip (Plain Language) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            lvl: 'Step 1 · Self-Help',
            title: 'Approved College Info',
            desc: 'Exam rules, fee circulars, syllabi & notes with official sources.',
            to: '/assistant',
            color: 'border-teal-200 bg-teal-50/70',
          },
          {
            lvl: 'Step 2 · Peer Support',
            title: 'Ask Seniors & Mentors',
            desc: 'Fresher doubts, exam prep tips & promoted FAQs anonymously.',
            to: '/community',
            color: 'border-indigo-200 bg-indigo-50/60',
          },
          {
            lvl: 'Step 3 · Guided Office Help',
            title: 'Matched Department Care',
            desc: 'Tell it once — connected privately to Accounts, Academics, or Hostel.',
            to: '/get-support',
            color: 'border-sky-200 bg-sky-50/60',
          },
          {
            lvl: 'Step 4 · Same-Day & Crisis Care',
            title: 'Counselling & Medical',
            desc: 'Confidential slots, duty doctors, crisis helplines & same-day care.',
            to: '/wellbeing',
            color: 'border-rose-200 bg-rose-50/60',
          },
        ].map((card) => (
          <Link
            key={card.lvl}
            to={card.to}
            className={`rounded-2xl border p-4 transition hover:shadow-soft ${card.color}`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              {card.lvl}
            </div>
            <div className="mt-1 text-sm font-bold text-navy-900">{card.title}</div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">{card.desc}</p>
          </Link>
        ))}
      </section>

      {/* Instant College Info Search */}
      <section className="glass-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Search Approved College Information
            </h2>
            <p className="text-xs text-slate-500">
              Instant lookup across verified demo circulars, fee policies, hostel rules &amp; exam regulations.
            </p>
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={infoSearch}
              onChange={(e) => setInfoSearch(e.target.value)}
              placeholder="Search rules, fee dates, bonafide..."
              className="input-field pl-9 py-2 text-xs"
            />
          </div>
        </div>

        {infoSearch.trim() ? (
          filteredDocs.length > 0 ? (
            <div className="grid md:grid-cols-2 gap-3">
              {filteredDocs.map((d) => (
                <div key={d.id} className="rounded-xl border border-teal-200/70 bg-teal-50/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-navy-900">{d.title}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-teal-700 border border-teal-200">
                      {d.source_code}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{d.summary}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-600 flex items-center justify-between">
              <span>No exact circular matched "{infoSearch}". Try asking AI Triage or Ask Privately.</span>
              <Link to="/ask-privately" className="font-semibold text-teal-700 hover:underline">
                Ask Privately →
              </Link>
            </div>
          )
        ) : (
          <div className="flex flex-wrap gap-2">
            {['fee reimbursement', 'attendance', 'bonafide', 'outpass', 'scholarship', 'lab manual'].map((tag) => (
              <button
                key={tag}
                onClick={() => setInfoSearch(tag)}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50"
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Recent Queries + Quick Services + Notifications & Events */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-navy-900">Your Recent Queries</h2>
              <p className="text-xs text-slate-500">
                Track every question from submission to resolution.
              </p>
            </div>
            <Link to="/ask-privately" className="text-xs font-bold text-teal-600 hover:text-teal-700">
              View all →
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : queries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center space-y-2">
              <ShieldCheck className="h-8 w-8 text-teal-600 mx-auto" />
              <div className="text-sm font-bold text-navy-900">No active queries yet</div>
              <p className="text-xs text-slate-500">
                Have a doubt? Ask privately or start with our AI Triage Assistant.
              </p>
              <Link to="/ask-privately" className="btn-primary mt-2">
                Ask Privately
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {queries.slice(0, 4).map((q) => (
                <Link
                  key={q.id}
                  to="/ask-privately"
                  className="block rounded-xl border border-slate-200/80 p-3.5 transition hover:border-teal-300 hover:bg-teal-50/20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-teal-700">{q.ticket_code}</span>
                    <div className="flex items-center gap-2">
                      <PriorityBadge priority={q.priority} />
                      <StatusBadge status={q.status} />
                    </div>
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-navy-900">{q.title}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span>{q.routed_department?.name}</span>
                    <span>•</span>
                    <span>{q.is_anonymous ? 'Identity Protected' : q.student_display}</span>
                    <span>•</span>
                    <span>{q.responses?.length || 0} response(s)</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="glass-card p-5">
            <h2 className="text-base font-bold text-navy-900 mb-3">Quick Support Access</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <Link to="/ask-privately" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300 hover:bg-teal-50/40 transition">
                <ShieldCheck className="h-5 w-5 text-teal-600 mb-1" />
                <div className="text-xs font-bold text-navy-900">Ask Privately</div>
                <div className="text-[11px] text-slate-500">Optional anonymity</div>
              </Link>
              <Link to="/resources" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300 hover:bg-teal-50/40 transition">
                <BookOpen className="h-5 w-5 text-sky-600 mb-1" />
                <div className="text-xs font-bold text-navy-900">Study Materials</div>
                <div className="text-[11px] text-slate-500">Notes &amp; requests</div>
              </Link>
              <Link to="/community" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300 hover:bg-teal-50/40 transition">
                <Users className="h-5 w-5 text-indigo-600 mb-1" />
                <div className="text-xs font-bold text-navy-900">Ask Seniors</div>
                <div className="text-[11px] text-slate-500">Mentors &amp; FAQs</div>
              </Link>
              <Link to="/wellbeing" className="rounded-xl border border-slate-200 p-3 hover:border-rose-300 hover:bg-rose-50/40 transition">
                <HeartHandshake className="h-5 w-5 text-rose-600 mb-1" />
                <div className="text-xs font-bold text-navy-900">Counselling</div>
                <div className="text-[11px] text-slate-500">Care &amp; duty doctor</div>
              </Link>
              <Link to="/campus-map" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300 hover:bg-teal-50/40 transition">
                <MapPin className="h-5 w-5 text-amber-600 mb-1" />
                <div className="text-xs font-bold text-navy-900">Campus Map</div>
                <div className="text-[11px] text-slate-500">Offices &amp; cabins</div>
              </Link>
              <Link to="/events" className="rounded-xl border border-slate-200 p-3 hover:border-teal-300 hover:bg-teal-50/40 transition">
                <CalendarDays className="h-5 w-5 text-emerald-600 mb-1" />
                <div className="text-xs font-bold text-navy-900">Happenings</div>
                <div className="text-[11px] text-slate-500">Events &amp; deadlines</div>
              </Link>
            </div>
          </div>

          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-navy-900">Recent Notifications</h2>
              <span className="text-xs font-semibold text-slate-500">
                {notifications.filter((n) => !n.is_read).length} unread
              </span>
            </div>
            {notifications.slice(0, 3).map((n) => (
              <Link
                key={n.id}
                to={n.link_path || '/'}
                className="block rounded-xl border border-slate-100 bg-slate-50/80 p-3 hover:bg-teal-50/40 transition"
              >
                <div className="text-xs font-bold text-navy-900">{n.title}</div>
                <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">{n.message}</p>
              </Link>
            ))}

            {events.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Upcoming Happening
                  </span>
                  <Link to="/events" className="text-xs font-semibold text-teal-600">
                    All Events →
                  </Link>
                </div>
                <Link
                  to="/events"
                  className="block rounded-xl border border-amber-200/70 bg-amber-50/40 p-3"
                >
                  <div className="text-xs font-bold text-navy-900">{events[0].title}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {events[0].event_date} · {events[0].venue}
                  </div>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
