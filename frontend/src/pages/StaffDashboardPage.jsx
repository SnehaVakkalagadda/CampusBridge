import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookPlus,
  CheckCircle2,
  Clock,
  Inbox,
  Lock,
  Send,
  ShieldAlert,
  Sparkles,
  TimerReset,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { PriorityBadge, StatusBadge, TriageLevelBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export default function StaffDashboardPage() {
  const { user, showToast, refreshNotifications } = useAuth();
  const [queries, setQueries] = useState([]);
  const [materialRequests, setMaterialRequests] = useState([]);
  const [selectedQuery, setSelectedQuery] = useState(null);
  const [eligibleAssignees, setEligibleAssignees] = useState([]);
  const [supportMap, setSupportMap] = useState([]);
  const [navTargetServiceId, setNavTargetServiceId] = useState('');
  const [navRouteReason, setNavRouteReason] = useState('');
  const [transferTargetServiceId, setTransferTargetServiceId] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [replyText, setReplyText] = useState('');
  const [attachmentLabel, setAttachmentLabel] = useState('');
  const [fulfillTarget, setFulfillTarget] = useState(null);
  const [fulfillForm, setFulfillForm] = useState({
    title: '',
    resource_type: 'Question Bank',
    description: '',
    content_preview: '',
  });

  const isAcademicStaff =
    (user?.role === 'staff' &&
      !['ACCOUNTS', 'HOSTEL', 'ANTI_RAGGING', 'STUDENT_SUPPORT'].includes(user?.department_code)) ||
    user?.role === 'admin';
  const isAccounts = user?.department_code === 'ACCOUNTS';
  const isNavigator = user?.department_code === 'STUDENT_SUPPORT';

  const loadData = async () => {
    try {
      const [inbox, matReqs, smap] = await Promise.all([
        api.getStaffInbox(statusFilter, priorityFilter),
        isAcademicStaff ? api.getMaterialRequests() : Promise.resolve([]),
        api.getSupportMap(),
      ]);
      setQueries(inbox);
      setMaterialRequests(matReqs);
      setSupportMap(smap);
      if (inbox.length > 0 && !selectedQuery) {
        setSelectedQuery(inbox[0]);
      } else if (selectedQuery) {
        const refreshed = inbox.find((q) => q.id === selectedQuery.id);
        setSelectedQuery(refreshed || inbox[0] || null);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter, priorityFilter, user?.role]);

  useEffect(() => {
    let active = true;
    async function loadAssignees() {
      if (!selectedQuery?.id) {
        setEligibleAssignees([]);
        return;
      }
      try {
        const list = await api.getEligibleAssignees(selectedQuery.id);
        if (active) setEligibleAssignees(list);
      } catch {
        if (active) setEligibleAssignees([]);
      }
    }
    loadAssignees();
    return () => {
      active = false;
    };
  }, [selectedQuery?.id]);

  const handleReassign = async (assigneeId) => {
    if (!selectedQuery || !assigneeId) return;
    try {
      const updated = await api.updateQueryStatus(selectedQuery.id, {
        assigned_to_id: Number(assigneeId),
      });
      setSelectedQuery(updated);
      await loadData();
      showToast('Case reassigned to eligible staff member.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleNavigatorRoute = async (e) => {
    e.preventDefault();
    if (!selectedQuery || !navTargetServiceId) return;
    try {
      const res = await api.routeNavigatorToService(selectedQuery.id, {
        service_id: Number(navTargetServiceId),
        reason: navRouteReason,
      });
      setNavTargetServiceId('');
      setNavRouteReason('');
      await loadData();
      await refreshNotifications();
      showToast(`Routed to ${res.service_name} (${res.downstream_ticket_code}) with approved summary.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleTransferWithHistory = async (e) => {
    e.preventDefault();
    if (!selectedQuery || !transferTargetServiceId) return;
    try {
      const updated = await api.transferQuery(selectedQuery.id, {
        target_service_id: Number(transferTargetServiceId),
        reason: transferReason,
      });
      setTransferTargetServiceId('');
      setTransferReason('');
      await loadData();
      await refreshNotifications();
      showToast(`Transferred to ${updated.primary_service?.name || updated.routed_department?.name} with full history preserved.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleStatusChange = async (queryId, newStatus) => {
    try {
      const updated = await api.updateQueryStatus(queryId, { status: newStatus });
      setSelectedQuery(updated);
      await loadData();
      await refreshNotifications();
      showToast(`Ticket updated to ${newStatus.replace('_', ' ')}.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleReply = async (e) => {
    e.preventDefault();
    if (!selectedQuery || !replyText.trim()) return;
    try {
      const updated = await api.addQueryResponse(selectedQuery.id, {
        message: replyText,
        attachment_label: attachmentLabel,
      });
      setSelectedQuery(updated);
      setReplyText('');
      setAttachmentLabel('');
      await loadData();
      await refreshNotifications();
      showToast('Official response sent & student notified.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleFulfillSubmit = async (e) => {
    e.preventDefault();
    if (!fulfillTarget) return;
    try {
      await api.fulfillMaterialRequest(fulfillTarget.id, fulfillForm);
      setFulfillTarget(null);
      await loadData();
      await refreshNotifications();
      showToast('Resource uploaded and all requesting students notified!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRunEscalationSweep = async () => {
    try {
      const res = await api.runEscalationCheck();
      await loadData();
      await refreshNotifications();
      showToast(
        res.escalated_count > 0
          ? `Auto-escalated ${res.escalated_count} overdue ticket(s): ${res.escalated_tickets.join(', ')}`
          : 'No unresponded tickets have breached SLA.'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSimulateOverdue = async (queryId) => {
    try {
      const res = await api.simulateTicketOverdue(queryId);
      await loadData();
      await refreshNotifications();
      showToast(`Simulated SLA timeout — auto-escalated ${res.escalated_tickets.join(', ')}!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openMaterialRequests = materialRequests.filter((m) => m.status !== 'fulfilled');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Handoff Inbox · {user?.department_name || user?.role_display}
          </h1>
          <p className="text-sm text-slate-600">
            Consented student handoff summaries, route reasons, contact promises, and escalation alerts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={handleRunEscalationSweep} className="btn-secondary py-2 text-xs">
            <TimerReset className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
            Check Promise Escalations
          </button>
          <select
            aria-label="Filter handoff tickets by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-auto py-2 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="received">Received</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="input-field w-auto py-2 text-xs"
          >
            <option value="all">All Priorities</option>
            <option value="Urgent">Urgent Only</option>
            <option value="High">High Only</option>
            <option value="Normal">Normal Only</option>
          </select>
        </div>
      </div>

      {/* Privacy Notice */}
      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex items-center gap-2.5 text-xs text-slate-600">
        <ShieldAlert className="h-4 w-4 text-teal-600 shrink-0" />
        <span>
          <strong>Role Privacy Enforced:</strong> Mental health &amp; medical tickets are visible only
          to authorised Counselling/Medical staff. Anonymous student queries display a protected member ID.
        </span>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Queue List */}
        <div className="lg:col-span-5 glass-card p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Routed Tickets ({queries.length})
            </span>
          </div>
          {queries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <Inbox className="h-7 w-7 text-slate-300 mx-auto" />
              <div>No tickets match these filters for your department.</div>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
              {queries.map((q) => (
                <button
                  key={q.id}
                  onClick={() => setSelectedQuery(q)}
                  className={`w-full text-left rounded-xl border p-3.5 transition ${
                    selectedQuery?.id === q.id
                      ? 'border-teal-500 bg-teal-50/50 shadow-sm'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold text-teal-700">
                      {q.ticket_code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {q.request_kind === 'third_party_consult' && (
                        <span className="inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-900">
                          Helper asking about a friend
                        </span>
                      )}
                      {q.request_kind === 'navigator' && (
                        <span className="inline-flex items-center rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-900">
                          Navigator
                        </span>
                      )}
                      {q.is_escalated && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          SLA Escalated
                        </span>
                      )}
                      <PriorityBadge priority={q.priority} />
                    </div>
                  </div>
                  <div className="mt-1.5 text-xs font-bold text-navy-900 line-clamp-2">{q.title}</div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">{q.student_display}</span>
                    <StatusBadge status={q.status} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Selected Ticket Detail */}
        <div className="lg:col-span-7 space-y-5">
          {selectedQuery ? (
            <div className="glass-card p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold text-teal-700">
                      {selectedQuery.ticket_code}
                    </span>
                    <TriageLevelBadge level={selectedQuery.triage_level} />
                    <PriorityBadge priority={selectedQuery.priority} />
                    {selectedQuery.request_kind === 'third_party_consult' && (
                      <span className="inline-flex items-center rounded-full bg-indigo-100 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-900">
                        Helper asking about a friend
                      </span>
                    )}
                    {selectedQuery.is_escalated && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <AlertTriangle className="h-3 w-3" />
                        SLA Escalated
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-extrabold text-navy-900">{selectedQuery.title}</h2>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    {selectedQuery.is_identity_hidden_for_viewer && (
                      <Lock className="h-3.5 w-3.5 text-teal-600" />
                    )}
                    <span>
                      From: <strong>{selectedQuery.student_display}</strong> ({selectedQuery.student_meta})
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {selectedQuery.first_contact_promise_label ||
                        `Promise: ${selectedQuery.sla_hours}h`} · Open {selectedQuery.hours_open}h
                    </span>
                    {!selectedQuery.is_escalated && selectedQuery.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => handleSimulateOverdue(selectedQuery.id)}
                        className="text-[11px] font-bold text-rose-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
                      >
                        Demo: Simulate Promise Timeout
                      </button>
                    )}
                  </div>
                  {selectedQuery.is_escalated && selectedQuery.escalation_reason && (
                    <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                      {selectedQuery.escalation_reason}
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {['assigned', 'in_progress', 'resolved'].map((st) => (
                      <button
                        key={st}
                        onClick={() => handleStatusChange(selectedQuery.id, st)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                          selectedQuery.status === st
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {st.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                  {eligibleAssignees.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <label htmlFor="reassign-select" className="font-semibold text-slate-600">
                        Handler:
                      </label>
                      <select
                        id="reassign-select"
                        aria-label="Reassign ticket to eligible staff"
                        value={selectedQuery.assigned_to?.id || ''}
                        onChange={(e) => handleReassign(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                      >
                        <option value="" disabled>
                          Assign handler...
                        </option>
                        {eligibleAssignees.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.full_name} ({a.designation || a.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Tell-It-Once Handoff Summary Card */}
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-teal-900">
                    <Sparkles className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                    Student-Approved Handoff Summary
                  </div>
                  {selectedQuery.contact_preference && (
                    <span className="rounded-full bg-white border border-teal-200 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                      Preferred contact: {selectedQuery.contact_preference}
                    </span>
                  )}
                </div>
                <p className="text-slate-700 whitespace-pre-line">
                  {selectedQuery.approved_summary || selectedQuery.ai_summary}
                </p>
                {selectedQuery.route_reason && (
                  <div className="rounded-lg bg-white/80 border border-teal-100 px-2.5 py-1.5 text-[11px] text-slate-700">
                    <strong className="text-navy-900">Route Reason:</strong> {selectedQuery.route_reason}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1">
                <div className="font-bold text-navy-900">Shared Request Details</div>
                <p className="leading-relaxed whitespace-pre-line">{selectedQuery.description}</p>
              </div>

              {/* Any Staff Transfer with History (keeps approved summary + full timeline) */}
              {supportMap.length > 0 && selectedQuery.request_kind !== 'navigator' && (
                <form
                  onSubmit={handleTransferWithHistory}
                  className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-navy-900">
                      Transfer to Another Eligible Service (Keeps Summary &amp; Full Timeline)
                    </span>
                    {selectedQuery.redirect_count > 0 && (
                      <span className="rounded-full bg-white border border-sky-200 px-2 py-0.5 text-[11px] font-bold text-sky-900">
                        Transferred {selectedQuery.redirect_count}x
                      </span>
                    )}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <select
                      aria-label="Transfer to another eligible support service"
                      required
                      value={transferTargetServiceId}
                      onChange={(e) => setTransferTargetServiceId(e.target.value)}
                      className="input-field bg-white text-xs"
                    >
                      <option value="">Choose eligible office...</option>
                      {supportMap
                        .filter((s) => s.access_type !== 'direct' && s.slug !== 'peer_mentors')
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                    <input
                      type="text"
                      aria-label="Transfer note for next office"
                      value={transferReason}
                      onChange={(e) => setTransferReason(e.target.value)}
                      placeholder="Optional transfer note (summary stays intact)..."
                      className="input-field bg-white text-xs"
                    />
                  </div>
                  <button type="submit" className="btn-secondary text-xs py-2">
                    Transfer with History
                  </button>
                </form>
              )}

              {(isNavigator || user?.role === 'admin') &&
                selectedQuery.request_kind === 'navigator' &&
                supportMap.length > 0 && (
                  <form
                    onSubmit={handleNavigatorRoute}
                    className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3 text-xs"
                  >
                    <div className="font-extrabold text-navy-900">
                      Navigator Action: Route to Downstream Service (Keeps Approved Summary)
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <select
                        aria-label="Choose destination support service"
                        required
                        value={navTargetServiceId}
                        onChange={(e) => setNavTargetServiceId(e.target.value)}
                        className="input-field bg-white text-xs"
                      >
                        <option value="">Select support service...</option>
                        {supportMap.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        aria-label="Handoff note for receiving service"
                        value={navRouteReason}
                        onChange={(e) => setNavRouteReason(e.target.value)}
                        placeholder="Optional handoff note (summary stays intact)..."
                        className="input-field bg-white text-xs"
                      />
                    </div>
                    <button type="submit" className="btn-navy text-xs py-2">
                      Route to Selected Service
                    </button>
                  </form>
                )}

              {/* Thread & Response */}
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Response History
                </div>
                {selectedQuery.responses?.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-xl border p-3 text-xs ${
                      r.is_official ? 'border-teal-200 bg-teal-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="font-bold text-navy-900">
                      {r.responder_name} ({r.responder_role})
                    </div>
                    <p className="mt-1 text-slate-700">{r.message}</p>
                  </div>
                ))}

                <form onSubmit={handleReply} className="space-y-2.5 pt-2 border-t border-slate-100">
                  <textarea
                    rows={3}
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write an official, supportive response..."
                    className="input-field"
                  />
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={attachmentLabel}
                      onChange={(e) => setAttachmentLabel(e.target.value)}
                      placeholder="Optional reference/circular label (e.g. Circular FIN-2026)"
                      className="input-field flex-1 text-xs py-2"
                    />
                    <button type="submit" className="btn-primary text-xs">
                      <Send className="h-3.5 w-3.5" />
                      Send Official Response
                    </button>
                  </div>
                  {isAccounts && (
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Circular FIN-2026 §3.2 (Late-Fee Exemption)',
                        'Scholarship Cell Guide §6.4 (ePass Verification)',
                        'Accounts Fee Installment Approval Note',
                      ].map((ref) => (
                        <button
                          key={ref}
                          type="button"
                          onClick={() => setAttachmentLabel(ref)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-teal-300"
                        >
                          + Attach {ref.split(' (')[0]}
                        </button>
                      ))}
                    </div>
                  )}
                </form>
              </div>
            </div>
          ) : (
            <div className="glass-card p-8 text-center text-sm text-slate-500">
              Select a routed ticket from the inbox to inspect and respond.
            </div>
          )}

          {/* Missing Material Fulfillment Queue (Academic Faculty & Admin Only) */}
          {isAcademicStaff && (
            <div className="glass-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BookPlus className="h-5 w-5 text-amber-600" />
                <div>
                  <h3 className="text-sm font-bold text-navy-900">
                    Open Missing Material Requests ({openMaterialRequests.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Upload once to fulfill demand and automatically notify all waiting students.
                  </p>
                </div>
              </div>

              {openMaterialRequests.length === 0 ? (
                <div className="text-xs text-emerald-700 flex items-center gap-1.5 py-2">
                  <CheckCircle2 className="h-4 w-4" />
                  All requested academic materials are fulfilled!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {openMaterialRequests.map((mr) => (
                    <div
                      key={mr.id}
                      className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-navy-900">{mr.title}</span>
                          <PriorityBadge priority={mr.urgency} />
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {mr.department} · Year {mr.year} · {mr.subject} ·{' '}
                          <strong>{mr.demand_count} student(s) waiting</strong>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setFulfillTarget(mr);
                          setFulfillForm({
                            title: mr.title,
                            resource_type: mr.resource_type,
                            description: `Uploaded by ${user.full_name} in response to ${mr.demand_count} student request(s).`,
                            content_preview: `Official ${mr.resource_type} for ${mr.subject} (${mr.department} Year ${mr.year}). Includes all syllabus topics and sample questions.`,
                          });
                        }}
                        className="btn-navy text-xs py-2 shrink-0"
                      >
                        Upload &amp; Fulfill
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {fulfillTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-navy-900">
                Publish Resource &amp; Notify {fulfillTarget.demand_count} Student(s)
              </h3>
              <button onClick={() => setFulfillTarget(null)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleFulfillSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={fulfillForm.title}
                onChange={(e) => setFulfillForm({ ...fulfillForm, title: e.target.value })}
                className="input-field"
              />
              <input
                type="text"
                required
                value={fulfillForm.description}
                onChange={(e) => setFulfillForm({ ...fulfillForm, description: e.target.value })}
                className="input-field"
              />
              <textarea
                rows={4}
                required
                value={fulfillForm.content_preview}
                onChange={(e) => setFulfillForm({ ...fulfillForm, content_preview: e.target.value })}
                className="input-field"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setFulfillTarget(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Publish &amp; Notify Students
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
