import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Lock,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { api } from '../api/client';
import QuickExitButton from '../components/QuickExitButton';
import { PriorityBadge, StatusBadge, TriageLevelBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const STATUS_LABELS = [
  { key: 'received', label: 'Received' },
  { key: 'assigned', label: 'Matched' },
  { key: 'in_progress', label: "Someone's been in touch" },
  { key: 'resolved', label: 'How did it go?' },
];
const STATUS_STEPS = ['received', 'assigned', 'in_progress', 'resolved'];

export default function AskPrivatelyPage() {
  const { user, showToast, refreshNotifications } = useAuth();
  const location = useLocation();
  const prefill = location.state?.prefill;

  const [categories, setCategories] = useState([]);
  const [checklists, setChecklists] = useState([]);
  const [queries, setQueries] = useState([]);
  const [selectedQuery, setSelectedQuery] = useState(null);
  const [loading, setLoading] = useState(true);

  // Composer state
  const [title, setTitle] = useState(prefill?.title || '');
  const [description, setDescription] = useState(prefill?.description || '');
  const [categorySlug, setCategorySlug] = useState(prefill?.category_slug || 'auto');
  const [isAnonymous, setIsAnonymous] = useState(prefill?.is_anonymous ?? true);
  const [subjectContext, setSubjectContext] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastCreated, setLastCreated] = useState(null);

  // Reply & Feedback state
  const [replyText, setReplyText] = useState('');
  const [fbStatus, setFbStatus] = useState('resolved');
  const [fbRating, setFbRating] = useState(5);
  const [fbComment, setFbComment] = useState('');
  const [shareExp, setShareExp] = useState(false);
  const [expStory, setExpStory] = useState('');
  const [expConsent, setExpConsent] = useState(false);

  const loadData = async () => {
    try {
      const [cats, mine, chks] = await Promise.all([
        api.getCategories(),
        api.getMyQueries(),
        api.getOfficeChecklists(),
      ]);
      setCategories(cats);
      setChecklists(chks);
      setQueries(mine);
      if (mine.length > 0 && !selectedQuery) {
        setSelectedQuery(mine[0]);
      } else if (selectedQuery) {
        const refreshed = mine.find((q) => q.id === selectedQuery.id);
        if (refreshed) setSelectedQuery(refreshed);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmitQuery = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await api.createQuery({
        title,
        description,
        category_slug: categorySlug === 'auto' ? null : categorySlug,
        is_anonymous: isAnonymous,
        subject_context: subjectContext,
      });
      setLastCreated(created);
      setSelectedQuery(created);
      setTitle('');
      setDescription('');
      setSubjectContext('');
      await loadData();
      await refreshNotifications();
      showToast(`Query ${created.ticket_code} routed to ${created.routed_department?.name}`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!selectedQuery || !replyText.trim()) return;
    try {
      const updated = await api.addQueryResponse(selectedQuery.id, { message: replyText });
      setSelectedQuery(updated);
      setReplyText('');
      await loadData();
      showToast('Follow-up message sent.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRevealIdentity = async () => {
    if (!selectedQuery) return;
    try {
      await api.revealIdentity(selectedQuery.id);
      await loadData();
      showToast('Your identity is now shared with the assigned staff member for follow-up.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (!selectedQuery) return;
    try {
      await api.submitQueryFeedback(selectedQuery.id, {
        resolution_status: fbStatus,
        rating: fbRating,
        comment: fbComment,
        share_anonymous_experience: shareExp,
        experience_story: expStory,
        experience_category: selectedQuery.category?.name,
        consent_given: expConsent,
      });
      await loadData();
      showToast('Thank you! Your feedback helps CampusBridge improve routing.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">Ask Privately &amp; Track Support</h1>
          <p className="text-sm text-slate-600">
            Submit requests comfortably with optional privacy protection and watch every step toward resolution.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/get-support"
            className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            Guided Support &amp; Talk to a person
          </Link>
          <QuickExitButton />
        </div>
      </div>

      {lastCreated && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
            <div className="text-xs sm:text-sm text-emerald-950">
              <div className="font-bold">
                Confirmation: {lastCreated.ticket_code} routed to {lastCreated.routed_department?.name}
              </div>
              <p className="text-xs text-emerald-800 mt-0.5">
                Category: <strong>{lastCreated.category?.name}</strong> · Priority:{' '}
                <strong>{lastCreated.priority}</strong> · Identity:{' '}
                <strong>{lastCreated.is_anonymous ? 'Hidden (Ask Privately)' : 'Visible'}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={() => setLastCreated(null)}
            className="text-xs font-bold text-emerald-800 hover:underline self-end sm:self-center"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Ask Privately Form */}
        <div className="lg:col-span-5 glass-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-teal-600" />
            <h2 className="text-base font-bold text-navy-900">Submit a New Query</h2>
          </div>

          <form onSubmit={handleSubmitQuery} className="space-y-4">
            {/* Prominent Anonymity Toggle */}
            <div
              className={`rounded-2xl border p-3.5 transition ${
                isAnonymous ? 'border-teal-300 bg-teal-50/70' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {isAnonymous ? (
                    <EyeOff className="h-4 w-4 text-teal-700" />
                  ) : (
                    <Eye className="h-4 w-4 text-slate-600" />
                  )}
                  <span className="text-xs font-bold text-navy-900">
                    Hide My Identity (Ask Privately)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAnonymous((v) => !v)}
                  role="switch"
                  aria-checked={isAnonymous}
                  aria-label="Hide my identity when submitting this request"
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    isAnonymous ? 'bg-teal-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                      isAnonymous ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              <p className="mt-2 text-[11px] text-slate-600 leading-relaxed">
                {isAnonymous
                  ? `Receiving staff only see "${user?.anon_alias || 'Campus Member'}". Your college login prevents spam, and you can choose to reveal your name later if needed.`
                  : 'Your name and branch/year will be shown to the assigned staff member for faster personal follow-up.'}
              </p>
            </div>

            <div>
              <label htmlFor="ask-title" className="block text-xs font-semibold text-slate-700 mb-1">
                Short Subject / Question Title
              </label>
              <input
                id="ask-title"
                type="text"
                required
                minLength={4}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Fee reimbursement pending for 3 weeks"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="ask-category" className="block text-xs font-semibold text-slate-700 mb-1">
                Support Area (Optional — safety rules still check first)
              </label>
              <select
                id="ask-category"
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="input-field"
              >
                <option value="auto">Smart Auto-Detect (Recommended)</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name} {c.is_sensitive ? '🔒' : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                Urgency is set automatically by safety and timing rules so urgent needs are never delayed.
              </p>
            </div>

            <div>
              <label htmlFor="ask-context" className="block text-xs font-semibold text-slate-700 mb-1">
                Subject / Context (Optional)
              </label>
              <input
                id="ask-context"
                type="text"
                value={subjectContext}
                onChange={(e) => setSubjectContext(e.target.value)}
                placeholder="e.g. Discrete Math CS202, Hostel Block B, or Scholarship"
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Describe Your Question or Situation
              </label>
              <textarea
                required
                minLength={8}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Write comfortably in your own words — no formal email format needed."
                className="input-field"
              />
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              <ShieldCheck className="h-4 w-4" />
              {submitting ? 'Routing Safely...' : 'Submit & Smart Route Query'}
            </button>
          </form>

          {/* Helpful Before-You-Visit Checklist Preview */}
          {categorySlug !== 'auto' &&
            checklists.filter((c) => c.category_slug === categorySlug).length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <ClipboardCheck className="h-4 w-4 text-amber-600" />
                  Visiting this office in person? Documents you may need:
                </div>
                {checklists
                  .filter((c) => c.category_slug === categorySlug)
                  .slice(0, 1)
                  .map((c) => (
                    <div key={c.id} className="text-[11px] text-slate-700 space-y-1">
                      <div className="font-bold text-navy-900">
                        {c.visit_purpose} ({c.office_counter})
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {c.required_documents.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            )}
        </div>

        {/* Right: Query Status Tracker & Thread */}
        <div className="lg:col-span-7 space-y-4">
          <div className="glass-card p-5">
            <h2 className="text-base font-bold text-navy-900 mb-3">
              My Tracked Queries ({queries.length})
            </h2>
            {loading ? (
              <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
            ) : queries.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                No queries submitted yet. Use the form on the left to ask privately!
              </p>
            ) : (
              <div className="flex gap-2.5 overflow-x-auto pb-2">
                {queries.map((q) => (
                  <button
                    key={q.id}
                    onClick={() => setSelectedQuery(q)}
                    className={`shrink-0 w-64 text-left rounded-xl border p-3 transition ${
                      selectedQuery?.id === q.id
                        ? 'border-teal-500 bg-teal-50/50 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold text-teal-700">
                        {q.ticket_code}
                      </span>
                      <StatusBadge status={q.status} />
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-navy-900 line-clamp-1">
                      {q.title}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 truncate">
                      {q.routed_department?.name}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedQuery && (
            <div className="glass-card p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold text-teal-700">
                      {selectedQuery.ticket_code}
                    </span>
                    <TriageLevelBadge level={selectedQuery.triage_level} />
                    <PriorityBadge priority={selectedQuery.priority} />
                    {selectedQuery.is_escalated && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <AlertTriangle className="h-3 w-3" />
                        Auto-Escalated
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-lg font-extrabold text-navy-900">
                    {selectedQuery.title}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>
                      Routed to <strong>{selectedQuery.routed_department?.name}</strong> ·{' '}
                      Owner:{' '}
                      <strong>
                        {selectedQuery.owner_name
                          ? `${selectedQuery.owner_name} (${selectedQuery.owner_role})`
                          : selectedQuery.owner_unassigned_label ||
                            `Unassigned – Navigator will assign by ${selectedQuery.first_contact_promise_label || 'next working day'}`}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {selectedQuery.first_contact_promise_label
                        ? selectedQuery.first_contact_promise_label
                        : `Response promise: ${selectedQuery.sla_hours}h (${selectedQuery.hours_open}h open)`}
                    </span>
                  </div>
                  {selectedQuery.is_escalated && selectedQuery.escalation_reason && (
                    <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                      {selectedQuery.escalation_reason}
                    </div>
                  )}
                </div>

                {selectedQuery.is_anonymous && !selectedQuery.identity_revealed && (
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-1 text-[11px] font-semibold text-teal-800">
                      <Lock className="h-3 w-3" />
                      Identity Hidden
                    </span>
                    <button
                      onClick={handleRevealIdentity}
                      className="text-[11px] font-semibold text-sky-700 hover:underline"
                    >
                      Reveal Identity for Follow-up
                    </button>
                  </div>
                )}
              </div>

              {/* Status Timeline */}
              <div className="grid grid-cols-4 gap-2 rounded-2xl bg-slate-50 p-3 border border-slate-200/70">
                {STATUS_LABELS.map((stepObj, i) => {
                  const activeIdx = STATUS_STEPS.indexOf(selectedQuery.status);
                  const reached = i <= activeIdx;
                  return (
                    <div key={stepObj.key} className="text-center">
                      <div
                        className={`mx-auto h-2.5 w-full rounded-full ${
                          reached ? 'bg-teal-600' : 'bg-slate-200'
                        }`}
                      />
                      <div
                        className={`mt-1.5 text-[11px] font-bold ${
                          reached ? 'text-navy-900' : 'text-slate-500'
                        }`}
                      >
                        {stepObj.label}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1.5">
                <div className="font-bold text-navy-900">Your Query Details</div>
                <p className="leading-relaxed">{selectedQuery.description}</p>
                {selectedQuery.official_source_ref && (
                  <div className="pt-1 text-[11px] font-semibold text-teal-700">
                    Matched Reference: {selectedQuery.official_source_ref}
                  </div>
                )}
              </div>

              {/* Conversation Thread */}
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Updates &amp; Responses ({selectedQuery.responses?.length || 0})
                </div>
                {selectedQuery.responses?.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    Awaiting first response from {selectedQuery.routed_department?.name}.
                  </p>
                ) : (
                  selectedQuery.responses.map((r) => (
                    <div
                      key={r.id}
                      className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                        r.is_official
                          ? 'border-teal-200 bg-teal-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-navy-900">
                          {r.responder_name}{' '}
                          <span className="font-normal text-slate-500">({r.responder_role})</span>
                        </span>
                        {r.is_official && (
                          <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            Official Response
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 leading-relaxed">{r.message}</p>
                      {r.attachment_label && (
                        <div className="text-[11px] font-semibold text-teal-700">
                          Attachment: {r.attachment_label}
                        </div>
                      )}
                    </div>
                  ))
                )}

                <form onSubmit={handleSendReply} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Add a follow-up detail..."
                    className="input-field flex-1"
                  />
                  <button type="submit" disabled={!replyText.trim()} className="btn-secondary">
                    <Send className="h-4 w-4" />
                    Send
                  </button>
                </form>
              </div>

              {/* Post-Resolution Feedback Loop */}
              <div className="border-t border-slate-200 pt-4">
                {selectedQuery.feedback ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs">
                    <div className="font-bold text-emerald-900">
                      Feedback Submitted ({selectedQuery.feedback.resolution_status.replace('_', ' ')}) ·{' '}
                      {selectedQuery.feedback.rating}/5 Stars
                    </div>
                    {selectedQuery.feedback.comment && (
                      <p className="text-emerald-800 mt-1">“{selectedQuery.feedback.comment}”</p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleFeedbackSubmit} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="text-xs font-bold text-navy-900">
                      Close the Feedback Loop — Did this response help?
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { val: 'resolved', label: 'Resolved' },
                        { val: 'partially_resolved', label: 'Partially Resolved' },
                        { val: 'unresolved', label: 'Still Unresolved' },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setFbStatus(opt.val)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition ${
                            fbStatus === opt.val
                              ? 'border-teal-600 bg-teal-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-600 mr-1">Helpfulness:</span>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setFbRating(n)}
                          aria-label={`Rate ${n} out of 5 stars`}
                          className="p-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              n <= fbRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>

                    <label htmlFor="ask-feedback-comment" className="sr-only">
                      Optional feedback comment
                    </label>
                    <input
                      id="ask-feedback-comment"
                      type="text"
                      value={fbComment}
                      onChange={(e) => setFbComment(e.target.value)}
                      placeholder="Optional comment on speed, clarity, or routing..."
                      className="input-field bg-white"
                    />

                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shareExp}
                        onChange={(e) => setShareExp(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-teal-600"
                      />
                      <span>
                        <strong>Optional:</strong> Share an anonymous Student Voice story to encourage other students (never required).
                      </span>
                    </label>

                    {shareExp && (
                      <div className="space-y-2 pl-5">
                        <textarea
                          rows={2}
                          value={expStory}
                          onChange={(e) => setExpStory(e.target.value)}
                          placeholder="Share how asking helped you (no personal details)..."
                          className="input-field bg-white"
                        />
                        <label className="flex items-center gap-2 text-[11px] text-slate-600">
                          <input
                            type="checkbox"
                            required={shareExp}
                            checked={expConsent}
                            onChange={(e) => setExpConsent(e.target.checked)}
                          />
                          I consent to display this non-identifying experience after moderation.
                        </label>
                      </div>
                    )}

                    <button type="submit" className="btn-navy text-xs">
                      Submit Feedback
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
