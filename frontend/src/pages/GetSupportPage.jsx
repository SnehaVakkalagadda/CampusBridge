import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  FastForward,
  HeartHandshake,
  HelpCircle,
  Lock,
  Mic,
  MicOff,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { api } from '../api/client';
import HelperFlow from '../components/HelperFlow';
import QuickExitButton from '../components/QuickExitButton';
import SafetyNetLine from '../components/SafetyNetLine';
import { PriorityBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const HUMAN_STATUS_STEPS = [
  'Received',
  'Matched',
  "Someone's been in touch",
  'How did it go?',
];

const ARJUN_SAMPLE =
  "My attendance is 68% and the exam form deadline is next week. My mentor sent me to the HOD, the HOD said Exam Cell, and the Exam Cell wants a new letter. I've explained this three times and nobody tells me who decides.";

const PRIYA_SAMPLE =
  "My scholarship hasn't been credited for 2 months, hostel fees are due this week, and I haven't been sleeping from stress.";

export default function GetSupportPage() {
  const { user, showToast, refreshNotifications } = useAuth();

  // Steps: welcome | tell | followups | understood | plan | status
  const [step, setStep] = useState('welcome');
  const [worriedAboutOther, setWorriedAboutOther] = useState(false);

  const [message, setMessage] = useState('');
  const [language, setLanguage] = useState('auto');
  const [listening, setListening] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  const [triage, setTriage] = useState(null);
  const [followUpAnswers, setFollowUpAnswers] = useState(['', '']);

  // Tell-it-once handoff controls
  const [supportMap, setSupportMap] = useState([]);
  const [selectedPrimaryId, setSelectedPrimaryId] = useState(null);
  const [selectedSecondaryId, setSelectedSecondaryId] = useState(null);
  const [sharedServiceIds, setSharedServiceIds] = useState([]);
  const [editableSummary, setEditableSummary] = useState('');
  const [contactPref, setContactPref] = useState('portal');
  const [isAnonymous, setIsAnonymous] = useState(false); // Default OFF (Anonymity First toggle)
  const [submitting, setSubmitting] = useState(false);
  const [weeklyStats, setWeeklyStats] = useState(null);

  // Active status & check-in list
  const [myQueries, setMyQueries] = useState([]);
  const [activeTicket, setActiveTicket] = useState(null);
  const [checkInNote, setCheckInNote] = useState('');

  const loadContext = async () => {
    try {
      const [smap, mine, stats] = await Promise.all([
        api.getSupportMap(),
        api.getMyQueries(),
        api.getSupportMapStats().catch(() => null),
      ]);
      setSupportMap(smap);
      setMyQueries(mine);
      if (stats) setWeeklyStats(stats);
      if (mine.length > 0 && !activeTicket) {
        setActiveTicket(mine[0]);
      } else if (activeTicket) {
        const refreshed = mine.find((q) => q.id === activeTicket.id);
        if (refreshed) setActiveTicket(refreshed);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadContext();
  }, []);

  const handleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast('Voice input is not supported in this browser — please type naturally.', 'info');
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (event) => {
      const t = event.results?.[0]?.[0]?.transcript;
      if (t) setMessage((prev) => (prev ? `${prev} ${t}` : t));
    };
    rec.start();
  };

  const runTriage = async (answers = null) => {
    if (!message.trim()) return;
    setAnalyzing(true);
    try {
      const res = await api.triageV2({
        message: message.trim(),
        language,
        follow_up_answers: answers,
        branch: user?.student_profile?.branch || 'CSE',
        year: user?.student_profile?.year || 1,
      });
      setTriage(res);

      const primary = res.routes?.[0] || null;
      const secondary = res.routes?.[1] || null;
      setSelectedPrimaryId(primary?.service_id || null);
      setSelectedSecondaryId(secondary?.service_id || null);
      setSharedServiceIds(res.routes?.map((r) => r.service_id) || []);
      setEditableSummary(res.summary_for_student || '');

      if (res.safety?.level === 'imminent' || res.third_party) {
        setStep('understood');
      } else if (!answers && res.follow_up_questions?.length > 0) {
        setStep('followups');
      } else {
        setStep('understood');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmitHandoff = async (urgentCallback = false) => {
    setSubmitting(true);
    try {
      const primarySvc = supportMap.find((s) => s.id === selectedPrimaryId);
      const routeReason =
        triage?.routes?.find((r) => r.service_id === selectedPrimaryId)?.reason_plain ||
        (primarySvc ? `Matched to ${primarySvc.name}` : 'Guided student support');

      const trimmedMessage = message.trim();
      const trimmedSummary = editableSummary.trim();
      const safeDescription =
        trimmedMessage.length >= 2
          ? trimmedMessage
          : trimmedSummary || 'Requested support via Get Support.';
      const safeTitle = urgentCallback
        ? 'Immediate wellbeing callback requested'
        : safeDescription.slice(0, 120) || 'Support request';

      const created = await api.createQuery({
        title: safeTitle,
        description: urgentCallback
          ? (trimmedMessage || 'Requested immediate wellbeing callback.')
          : safeDescription,
        approved_summary: urgentCallback
          ? 'Urgent wellbeing check-in requested. Student asked for a callback today.'
          : trimmedSummary,
        contact_preference: urgentCallback ? 'phone_callback' : contactPref,
        shared_service_ids: sharedServiceIds,
        primary_service_id: selectedPrimaryId,
        secondary_service_id: selectedSecondaryId,
        route_reason: routeReason,
        is_anonymous: isAnonymous,
      });
      setActiveTicket(created);
      await loadContext();
      await refreshNotifications();
      setStep('status');
      showToast(
        urgentCallback
          ? `Urgent callback request ${created.ticket_code} sent to Counsellors.`
          : `Request ${created.ticket_code} shared safely.`
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTalkToHumanNavigator = () => {
    const navSvc = supportMap.find((s) => s.slug === 'support_navigator');
    if (navSvc) {
      setSelectedPrimaryId(navSvc.id);
      setSharedServiceIds([navSvc.id]);
      setStep('plan');
      showToast('Matched to a human Student Support Navigator.');
    }
  };

  const handleCheckIn = async (outcome) => {
    if (!activeTicket) return;
    try {
      await api.submitCheckIn(activeTicket.id, { outcome, note: checkInNote });
      setCheckInNote('');
      await loadContext();
      await refreshNotifications();
      showToast(
        outcome === 'no'
          ? 'Routing reopened — a support coordinator will follow up with you.'
          : 'Thank you for letting us know!'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleFastForwardCheckIn = async () => {
    if (!activeTicket) return;
    try {
      await api.fastForwardCheckIn(activeTicket.id);
      await loadContext();
      showToast('Fast-forwarded 3 days — check-in prompt is now ready.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleChangeActiveRoute = async (newSvcId) => {
    if (!activeTicket || !newSvcId) return;
    try {
      const res = await api.changeQueryRoute(activeTicket.id, { service_id: Number(newSvcId) });
      await loadContext();
      showToast(`Route updated to ${res.service_name}.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const toggleShareService = (svcId) => {
    setSharedServiceIds((prev) =>
      prev.includes(svcId) ? prev.filter((id) => id !== svcId) : [...prev, svcId]
    );
  };

  const primaryRouteObj =
    triage?.routes?.find((r) => r.service_id === selectedPrimaryId) ||
    triage?.routes?.[0] ||
    null;

  return (
    <div className="space-y-6">
      {/* Top Bar: Guided Stepper + Talk to a Person + Quick Exit */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">Get Support</h1>
          <p className="text-sm text-slate-700">
            Explain once in your own words. You control what gets shared and who sees it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStep('status')}
            className="btn-secondary text-xs py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <Clock className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            My Requests ({myQueries.length})
          </button>
          <Link
            to="/support-navigator"
            className="btn-secondary text-xs py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <UserCheck className="h-3.5 w-3.5 text-navy-900" aria-hidden="true" />
            Talk to a person instead
          </Link>
          <QuickExitButton />
        </div>
      </div>

      {/* Step Indicator */}
      <nav aria-label="Support flow progress" className="glass-card p-3 flex flex-wrap gap-2">
        {[
          { id: 'welcome', label: '1. Privacy & Choice' },
          { id: 'tell', label: '2. Your Situation' },
          { id: 'followups', label: '3. Quick Questions' },
          { id: 'understood', label: '4. What We Understood' },
          { id: 'plan', label: '5. Your Plan & Approval' },
          { id: 'status', label: '6. Status & Check-In' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              if (item.id === 'welcome' || item.id === 'tell' || item.id === 'status' || triage) {
                setStep(item.id);
              }
            }}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
              step === item.id
                ? 'bg-navy-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* SCREEN 1: Welcome & Privacy Limits */}
      {step === 'welcome' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 glass-card p-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-bold text-teal-800">
              <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
              Your privacy, explained plainly
            </div>
            <h2 className="text-xl font-extrabold text-navy-900">
              You only need to tell your story once.
            </h2>
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                <div className="font-bold text-navy-900">What is shared</div>
                <p className="text-slate-700 leading-relaxed">
                  Only the short summary you review and approve — your original raw message stays private to you.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                <div className="font-bold text-navy-900">With whom</div>
                <p className="text-slate-700 leading-relaxed">
                  Only the specific office or counsellor you check. Mental health and harassment reports never go to peers or academic faculty.
                </p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-1">
                <div className="font-bold text-amber-950">Limits of confidentiality</div>
                <p className="text-amber-900 leading-relaxed">
                  If your message shows an immediate risk to life or safety, campus counsellors and 24/7 care staff are alerted right away so a human can help.
                </p>
              </div>
            </div>

            {/* Anonymity First Toggle (Step 1, default OFF) */}
            <div
              className={`rounded-2xl border p-4 transition ${
                isAnonymous ? 'border-teal-300 bg-teal-50/70' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {isAnonymous ? (
                    <EyeOff className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4 text-slate-700" aria-hidden="true" />
                  )}
                  <span className="text-xs font-extrabold text-navy-900">Ask anonymously</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isAnonymous}
                  aria-label="Ask anonymously toggle"
                  onClick={() => setIsAnonymous((v) => !v)}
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
              <p className="mt-1.5 text-xs text-slate-700">
                {isAnonymous
                  ? 'Staff will see a one-time private alias (e.g. Anon-#4A9C) instead of your name.'
                  : 'Staff will see your name and branch/year so they can address you directly and follow up faster.'}
              </p>
            </div>

            {/* Visible Follow-Through Weekly Stats Strip */}
            {weeklyStats && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-800">
                  {weeklyStats.label}
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-slate-50 p-2.5">
                    <div className="text-lg font-extrabold text-navy-900">{weeklyStats.requests_answered}</div>
                    <div className="text-[11px] text-slate-600">Requests answered</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2.5">
                    <div className="text-lg font-extrabold text-teal-700">{weeklyStats.median_first_reply_hours}h</div>
                    <div className="text-[11px] text-slate-600">Median first reply</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2.5">
                    <div className="text-lg font-extrabold text-emerald-700">{weeklyStats.within_promise_pct}%</div>
                    <div className="text-[11px] text-slate-600">Within promise</div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setWorriedAboutOther(false);
                  setStep('tell');
                }}
                className="btn-primary py-3 px-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                Start — Tell us what&apos;s going on
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setWorriedAboutOther((v) => !v)}
                className="btn-secondary py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <HelpCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />
                I&apos;m worried about someone else
              </button>
            </div>

            {worriedAboutOther && (
              <HelperFlow
                onStartOwnSupport={() => {
                  setWorriedAboutOther(false);
                  setStep('tell');
                }}
                onClose={() => setWorriedAboutOther(false)}
              />
            )}
          </div>

          <div className="lg:col-span-4 glass-card p-5 space-y-3 bg-teal-50/40 border-teal-200">
            <h2 className="text-sm font-extrabold text-navy-900">Prefer to talk to a person?</h2>
            <p className="text-xs text-slate-700 leading-relaxed">
              You never have to use automated matching. Reach a human Student Support Navigator or browse all 13 campus support services anytime.
            </p>
            <Link
              to="/support-navigator"
              className="btn-navy w-full text-xs text-center"
            >
              Connect with Support Navigator
            </Link>
            <Link to="/campus-map" className="btn-secondary w-full text-xs">
              View Campus Offices &amp; Checklists
            </Link>
          </div>
        </div>
      )}

      {/* SCREEN 2: Tell us what's going on */}
      {step === 'tell' && (
        <div className="glass-card p-6 space-y-5 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-navy-900">Tell us what&apos;s going on</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMessage(ARJUN_SAMPLE)}
                className="rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
              >
                Load Arjun Demo Scenario
              </button>
              <button
                type="button"
                onClick={() => setMessage(PRIYA_SAMPLE)}
                className="rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
              >
                Load Priya Demo Scenario
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="support-language" className="block text-xs font-bold text-slate-700 mb-1">
                Language (Auto-detect or choose manually)
              </label>
              <select
                id="support-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="input-field"
              >
                <option value="auto">Auto-Detect (Recommended)</option>
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="te">Telugu (తెలుగు)</option>
                <option value="hinglish">Hinglish (Hindi in Latin script)</option>
                <option value="tenglish">Tenglish (Telugu in Latin script)</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleVoice}
                aria-label={listening ? 'Stop voice input' : 'Speak your question using microphone'}
                className={`btn-secondary w-full ${listening ? 'border-rose-400 bg-rose-50 text-rose-700' : ''}`}
              >
                {listening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
                {listening ? 'Listening...' : 'Use Voice Input'}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="support-message" className="block text-xs font-bold text-slate-700 mb-1">
              Your situation (English, Hindi, Telugu, Hinglish, or Tenglish)
            </label>
            <textarea
              id="support-message"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write freely — even if multiple things are happening at once (e.g. scholarship delay, hostel fee due, trouble sleeping, or assignment stress)."
              className="input-field"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => setStep('welcome')} className="btn-secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              disabled={analyzing || message.trim().length < 2}
              onClick={() => runTriage(null)}
              className="btn-primary py-3 px-6"
            >
              {analyzing ? 'Understanding your needs...' : 'Continue'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* SCREEN 3: Up to 2 gentle, skippable follow-ups */}
      {step === 'followups' && triage && (
        <div className="glass-card p-6 space-y-5 max-w-2xl">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Optional Quick Questions (You can skip these)
            </div>
            <h2 className="text-lg font-extrabold text-navy-900 mt-1">
              Two short questions to make your match even more accurate
            </h2>
          </div>

          <div className="space-y-4">
            {triage.follow_up_questions.map((qText, idx) => (
              <div key={idx}>
                <label htmlFor={`followup-${idx}`} className="block text-xs font-bold text-slate-800 mb-1.5">
                  {qText}
                </label>
                <input
                  id={`followup-${idx}`}
                  type="text"
                  value={followUpAnswers[idx] || ''}
                  onChange={(e) => {
                    const next = [...followUpAnswers];
                    next[idx] = e.target.value;
                    setFollowUpAnswers(next);
                  }}
                  placeholder="Optional short answer..."
                  className="input-field"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => setStep('understood')} className="btn-secondary">
              Skip questions
            </button>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => runTriage(followUpAnswers)}
              className="btn-primary"
            >
              Update my plan
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* SCREEN 4: Crisis Safety Branch OR "Here's what we understood" + Routes */}
      {step === 'understood' && triage && (
        <div className="space-y-5">
          {/* EMERGENCY MEDICAL PANEL (direct call, no form/queue) */}
          {triage.medical_emergency && triage.emergency_panel ? (
            <div className="rounded-3xl border-2 border-rose-500 bg-rose-50 p-6 sm:p-8 space-y-5 shadow-card">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-7 w-7 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1.5">
                  <h2 className="text-xl font-extrabold text-rose-950">
                    {triage.emergency_panel.title || 'Emergency – call now'}
                  </h2>
                  <p className="text-sm text-rose-900 leading-relaxed">
                    {triage.emergency_panel.message}
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {triage.emergency_panel.contacts?.map((c) => (
                  <div key={c.name} className="rounded-2xl bg-white border border-rose-200 p-4 space-y-1 text-xs">
                    <div className="font-bold text-navy-900">{c.name}</div>
                    <div className="flex items-center gap-2 text-sm font-extrabold text-rose-700">
                      <PhoneCall className="h-4 w-4" aria-hidden="true" />
                      {c.phone}
                    </div>
                    <div className="text-slate-600">{c.location}</div>
                    <div className="text-slate-600">{c.hours}</div>
                  </div>
                ))}
              </div>

              {triage.emergency_panel.out_of_hours_alternative && (
                <div className="rounded-xl bg-white border border-amber-200 p-3.5 text-xs text-slate-800">
                  <strong>Out-of-hours care:</strong> {triage.emergency_panel.out_of_hours_alternative}
                </div>
              )}

              {triage.crisis_contacts?.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  {triage.crisis_contacts.map((c) => (
                    <div key={c.name} className="rounded-xl bg-white border border-rose-200 p-3">
                      <div className="font-bold text-navy-900">{c.name}</div>
                      <div className="font-extrabold text-rose-700 mt-0.5">{c.phone}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <a
                  href={triage.emergency_panel.call_now_href || 'tel:+919845011223'}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                >
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                  Call now (Medical Centre Demo)
                </a>
                <QuickExitButton className="py-3" />
              </div>
            </div>
          ) : triage.safety?.level === 'imminent' && !triage.third_party ? (
            <div className="rounded-3xl border-2 border-rose-400 bg-rose-50 p-6 sm:p-8 space-y-5 shadow-card">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-7 w-7 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-2">
                  <h2 className="text-xl font-extrabold text-rose-950">
                    You matter, and immediate human support is right here.
                  </h2>
                  <p className="text-sm text-rose-900 leading-relaxed">
                    Please reach someone right away using the numbers below, or tap{' '}
                    <strong>Request a callback today</strong> so our campus counselling team calls you immediately.
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {triage.crisis_contacts?.map((c) => (
                  <div key={c.name} className="rounded-2xl bg-white border border-rose-200 p-4 space-y-1">
                    <div className="text-xs font-bold text-navy-900">{c.name}</div>
                    <div className="flex items-center gap-2 text-base font-extrabold text-rose-700">
                      <PhoneCall className="h-4 w-4" aria-hidden="true" />
                      {c.phone}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitHandoff(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                >
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                  {submitting ? 'Connecting...' : 'Request a callback today'}
                </button>
                <QuickExitButton className="py-3" />
              </div>
            </div>
          ) : triage.third_party ? (
            /* THIRD-PARTY WORRIED ABOUT SOMEONE ELSE BRANCH */
            <div className="rounded-3xl border border-amber-300 bg-amber-50/70 p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-navy-900">
                Guidance for helping a friend or roommate safely
              </h2>
              <p className="text-xs font-semibold text-amber-950">
                No ticket or record will be created about your friend.
              </p>
              <ul className="list-disc pl-5 text-sm text-slate-800 space-y-1.5">
                {triage.third_party.guidance.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
              <div className="grid sm:grid-cols-2 gap-3">
                {triage.crisis_contacts?.map((c) => (
                  <div key={c.name} className="rounded-xl bg-white border border-amber-200 p-3.5 text-xs">
                    <div className="font-bold text-navy-900">{c.name}</div>
                    <div className="font-extrabold text-rose-700 mt-0.5">{c.phone}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* NORMAL / CONCERN DUAL-ROUTE UNDERSTANDING */
            <div className="space-y-5">
              <div className="glass-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-bold text-teal-800">
                    <Sparkles className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                    {triage.engine_label} · Language: {triage.detected_language.toUpperCase()}
                  </div>
                  <span className="text-xs font-semibold text-slate-600">
                    Match confidence: <strong className="capitalize">{triage.confidence}</strong>
                  </span>
                </div>

                <h2 className="text-lg font-extrabold text-navy-900">Here&apos;s what we understood</h2>
                <p className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm text-navy-900 leading-relaxed">
                  {triage.summary_for_student}
                </p>

                {triage.declined_clinical_advice && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950 font-medium">
                    CampusBridge does not provide clinical diagnoses or medication advice. We&apos;ve matched you directly with a qualified campus professional.
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {triage.needs?.map((n, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-bold text-indigo-900"
                    >
                      Need: {n.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Matched Services */}
              <div className="grid md:grid-cols-2 gap-4">
                {triage.routes?.map((rt) => (
                  <div key={rt.service_id} className="glass-card p-5 space-y-3 border-teal-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-navy-900 px-2.5 py-0.5 text-[11px] font-bold text-white uppercase">
                        {rt.role === 'primary' ? 'Primary Support' : 'Alongside Wellbeing Support'}
                      </span>
                      <span className="text-xs font-semibold text-teal-800">
                        {rt.access_type === 'direct'
                          ? 'Direct Walk-In / Call'
                          : `Wait: ${rt.current_wait_days === 0 ? 'Same day' : `${rt.current_wait_days} day(s)`}`}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-navy-900">{rt.name}</h3>
                    <p className="text-xs text-slate-700 leading-relaxed">{rt.reason_plain}</p>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1 text-slate-700">
                      <div><strong>Hours:</strong> {rt.hours}</div>
                      <div><strong>Location:</strong> {rt.location}</div>
                      <div><strong>Contact:</strong> {rt.contact_channel}</div>
                      {rt.out_of_hours_alternative && (
                        <div><strong>Out-of-hours:</strong> {rt.out_of_hours_alternative}</div>
                      )}
                    </div>
                    {rt.access_type === 'direct' && (
                      <a
                        href="tel:+919845011223"
                        className="btn-primary w-full justify-center text-xs"
                      >
                        <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                        Call now
                      </a>
                    )}
                  </div>
                ))}
              </div>

              {/* Office Checklists (shown here too so Exam Cell med certificate steps are unmistakable) */}
              {triage.office_checklists?.length > 0 && (
                <div className="glass-card p-5 space-y-2 border-amber-200 bg-amber-50/40">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950">
                    <ClipboardCheck className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    Before Visiting: Checklist
                  </div>
                  {triage.office_checklists.map((chk) => (
                    <div key={chk.id} className="rounded-xl bg-white border border-amber-200 p-3 text-xs space-y-1">
                      <div className="font-bold text-navy-900">{chk.visit_purpose}</div>
                      <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                        {chk.required_documents?.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {/* Student Control: Hide ticket queue form if direct-access medical only */}
              {triage.direct_access_only ? (
                <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 text-xs text-teal-950 flex flex-wrap items-center justify-between gap-3">
                  <span>
                    <strong>No online ticket needed:</strong> Campus Medical Centre sees students directly via walk-in or phone.
                  </span>
                  <Link to="/wellbeing?tab=medical" className="btn-secondary text-xs">
                    View Duty Doctors &amp; Ambulance Info
                  </Link>
                </div>
              ) : (
                <div className="glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex-1">
                    <label htmlFor="change-primary-route" className="block text-xs font-bold text-navy-900 mb-1">
                      Prefer a different office? You can change your primary route:
                    </label>
                    <select
                      id="change-primary-route"
                      value={selectedPrimaryId || ''}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSelectedPrimaryId(val);
                        setSharedServiceIds((prev) => (prev.includes(val) ? prev : [val, ...prev]));
                      }}
                      className="input-field max-w-md"
                    >
                      {supportMap
                        .filter((s) => s.slug !== 'medical_centre')
                        .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.hours})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setStep('plan')}
                    className="btn-primary py-3 px-6 shrink-0"
                  >
                    Review Your Plan &amp; Handoff
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              <SafetyNetLine />
            </div>
          )}
        </div>
      )}

      {/* SCREEN 5: Your Plan (Promise, While-You-Wait, Tell-It-Once Approval) */}
      {step === 'plan' && triage && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 glass-card p-6 space-y-5">
            <h2 className="text-lg font-extrabold text-navy-900">
              Approve what gets shared (&ldquo;Tell it once&rdquo;)
            </h2>

            {primaryRouteObj && (
              <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 flex items-center gap-3">
                <Calendar className="h-5 w-5 text-teal-700 shrink-0" aria-hidden="true" />
                <div className="text-xs text-teal-950">
                  <div className="font-extrabold">First-contact promise</div>
                  <div>
                    Someone from <strong>{primaryRouteObj.name}</strong> will contact you by{' '}
                    <strong>{primaryRouteObj.first_contact_promise}</strong>.
                  </div>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="approved-summary" className="block text-xs font-bold text-slate-800 mb-1">
                Edit the 3-line summary shared with staff (your original message stays private to you)
              </label>
              <textarea
                id="approved-summary"
                rows={3}
                value={editableSummary}
                onChange={(e) => setEditableSummary(e.target.value)}
                className="input-field"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">
                Choose which service(s) may see this summary:
              </div>
              <div className="space-y-2">
                {triage.routes?.map((rt) => (
                  <label
                    key={rt.service_id}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-xs cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={sharedServiceIds.includes(rt.service_id)}
                      onChange={() => toggleShareService(rt.service_id)}
                      className="rounded text-teal-600"
                    />
                    <span className="font-bold text-navy-900">{rt.name}</span>
                    <span className="text-slate-500">({rt.role})</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-pref" className="block text-xs font-bold text-slate-800 mb-1">
                  How should they contact you?
                </label>
                <select
                  id="contact-pref"
                  value={contactPref}
                  onChange={(e) => setContactPref(e.target.value)}
                  className="input-field"
                >
                  <option value="portal">Private message inside CampusBridge</option>
                  <option value="email">College email</option>
                  <option value="phone_callback">Phone callback</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setIsAnonymous((v) => !v)}
                  aria-pressed={isAnonymous}
                  className={`w-full flex items-center justify-between rounded-xl border p-2.5 text-xs font-bold transition ${
                    isAnonymous ? 'border-teal-500 bg-teal-50 text-teal-900' : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {isAnonymous ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    {isAnonymous ? 'Hide My Identity (Private Alias)' : 'Share My Name'}
                  </span>
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button type="button" onClick={() => setStep('understood')} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                disabled={submitting || !editableSummary.trim()}
                onClick={() => handleSubmitHandoff(false)}
                className="btn-primary py-3 px-6"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Sending safely...' : 'Approve & Send Support Plan'}
              </button>
            </div>
          </div>

          {/* Right Column: While-You-Wait Bridge + Office Checklist */}
          <div className="lg:col-span-5 space-y-4">
            {triage.while_you_wait?.length > 0 && (
              <div className="glass-card p-5 space-y-3 border-indigo-200 bg-indigo-50/40">
                <div className="flex items-center gap-2 text-sm font-extrabold text-indigo-950">
                  <HeartHandshake className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                  While You Wait — Helpful Options Now
                </div>
                <p className="text-xs text-slate-700">
                  Because routine appointments can take a few days, these verified campus options are available sooner:
                </p>
                <div className="space-y-2">
                  {triage.while_you_wait.map((opt, idx) => (
                    <div key={idx} className="rounded-xl bg-white border border-indigo-200 p-3 text-xs space-y-0.5">
                      <div className="font-bold text-navy-900">{opt.title}</div>
                      <div className="text-indigo-800 font-semibold">{opt.timing}</div>
                      <div className="text-slate-600">{opt.location}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {triage.office_checklists?.length > 0 && (
              <div className="glass-card p-5 space-y-3 border-amber-200 bg-amber-50/40">
                <div className="flex items-center gap-2 text-sm font-extrabold text-amber-950">
                  <ClipboardCheck className="h-4 w-4 text-amber-700" aria-hidden="true" />
                  If You Visit In Person — Documents Checklist
                </div>
                {triage.office_checklists.map((chk) => (
                  <div key={chk.id} className="rounded-xl bg-white border border-amber-200 p-3 text-xs space-y-1">
                    <div className="font-bold text-navy-900">
                      {chk.visit_purpose} ({chk.office_counter})
                    </div>
                    <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                      {chk.required_documents.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
          <SafetyNetLine className="lg:col-span-12" />
        </div>
      )}

      {/* SCREEN 6: Student Status (4 human states) + 3-Day Check-In */}
      {step === 'status' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 glass-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-navy-900">Your Support Requests</h2>
              <button
                type="button"
                onClick={() => setStep('tell')}
                className="text-xs font-bold text-teal-700 hover:underline"
              >
                + New Request
              </button>
            </div>
            {myQueries.length === 0 ? (
              <p className="text-xs text-slate-600 py-4">No support requests yet.</p>
            ) : (
              <div className="space-y-2">
                {myQueries.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setActiveTicket(q)}
                    className={`w-full text-left rounded-xl border p-3 transition ${
                      activeTicket?.id === q.id
                        ? 'border-teal-600 bg-teal-50/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold text-teal-800">{q.ticket_code}</span>
                      <span className="font-bold text-navy-900">{q.student_status}</span>
                    </div>
                    <div className="mt-1 text-xs font-bold text-navy-900 line-clamp-1">{q.title}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8">
            {activeTicket ? (
              <div className="glass-card p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold text-teal-800">
                        {activeTicket.ticket_code}
                      </span>
                      <PriorityBadge priority={activeTicket.priority} />
                      {activeTicket.is_escalated && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Prioritized Follow-Up
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg font-extrabold text-navy-900">{activeTicket.title}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Matched to <strong>{activeTicket.primary_service?.name || activeTicket.routed_department?.name}</strong>
                      {activeTicket.secondary_service && ` + ${activeTicket.secondary_service.name}`}
                      {activeTicket.redirect_count > 0 && ` · Transferred ${activeTicket.redirect_count}x (history preserved)`}
                    </p>
                    <p className="text-xs text-navy-900 mt-1">
                      <strong>Current owner:</strong>{' '}
                      {activeTicket.owner_name
                        ? `${activeTicket.owner_name} (${activeTicket.owner_role})`
                        : activeTicket.owner_unassigned_label ||
                          `Unassigned – Navigator will assign by ${activeTicket.first_contact_promise_label || 'next working day'}`}
                    </p>
                  </div>

                  {activeTicket.first_contact_promise_label && (
                    <div className="rounded-xl bg-teal-50 border border-teal-200 px-3 py-2 text-xs text-teal-950">
                      <span className="block text-[11px] font-semibold">First-contact promise</span>
                      <strong>{activeTicket.first_contact_promise_label}</strong>
                    </div>
                  )}
                </div>

                {/* 4 Human States */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl bg-slate-50 p-3 border border-slate-200">
                  {HUMAN_STATUS_STEPS.map((label, idx) => {
                    const activeIdx = HUMAN_STATUS_STEPS.indexOf(activeTicket.student_status);
                    const reached = idx <= (activeIdx === -1 ? 0 : activeIdx);
                    return (
                      <div key={label} className="text-center">
                        <div className={`h-2.5 w-full rounded-full ${reached ? 'bg-teal-600' : 'bg-slate-200'}`} />
                        <div className={`mt-1.5 text-[11px] font-bold ${reached ? 'text-navy-900' : 'text-slate-500'}`}>
                          {label}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Shared Summary + Student Route Switcher */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-2">
                  <div className="font-bold text-navy-900">Summary shared with support team</div>
                  <p className="text-slate-700">{activeTicket.approved_summary || activeTicket.description}</p>
                  {activeTicket.route_reason && (
                    <div className="text-[11px] text-teal-800 font-semibold">
                      Why matched: {activeTicket.route_reason}
                    </div>
                  )}
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <label htmlFor="ticket-change-route" className="text-[11px] font-bold text-slate-700">
                      Need a different office?
                    </label>
                    <select
                      id="ticket-change-route"
                      value={activeTicket.primary_service?.id || ''}
                      onChange={(e) => handleChangeActiveRoute(e.target.value)}
                      className="input-field py-1 text-xs w-auto"
                    >
                      <option value="">Switch route...</option>
                      {supportMap
                        .filter((s) => s.slug !== 'medical_centre')
                        .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Visible Timeline of Office Actions & Updates */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Timeline of Office Actions ({(activeTicket.responses?.length || 0) + 1})
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs flex items-center justify-between gap-2">
                    <span>
                      <strong>Request received</strong> · Matched to{' '}
                      {activeTicket.primary_service?.name || activeTicket.routed_department?.name}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {new Date(activeTicket.created_at).toLocaleString()}
                    </span>
                  </div>
                  {activeTicket.responses?.map((r) => (
                    <div
                      key={r.id}
                      className={`rounded-xl border p-3 text-xs ${
                        (r.attachment_label || '').startsWith('Transfer #')
                          ? 'border-indigo-200 bg-indigo-50/60'
                          : 'border-teal-200 bg-teal-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-navy-900">
                          {r.responder_name} ({r.responder_role})
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {new Date(r.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-800">{r.message}</p>
                    </div>
                  ))}
                </div>

                {/* 3-Day Check-In Loop */}
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-extrabold text-navy-900">
                      Follow-up Check-In: Did you get the help you needed?
                    </div>
                    <button
                      type="button"
                      onClick={handleFastForwardCheckIn}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-50"
                    >
                      <FastForward className="h-3 w-3" aria-hidden="true" />
                      Demo: Fast-forward 3 days
                    </button>
                  </div>

                  {activeTicket.checkin_due_at && new Date(activeTicket.checkin_due_at) <= new Date() && (
                    <div className="rounded-xl border border-indigo-300 bg-white px-3.5 py-2.5 text-xs text-indigo-950 font-semibold">
                      3-Day Check-In Ready: Even if your issue hasn&apos;t been solved yet, let us know below so we can keep supporting you or escalate immediately.
                    </div>
                  )}

                  {activeTicket.checkin_status && activeTicket.checkin_status !== 'pending' ? (
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      Check-in recorded: &ldquo;{activeTicket.checkin_status.toUpperCase()}&rdquo;
                      {activeTicket.checkin_status === 'no' && ' — Routing has been reopened for follow-up.'}
                    </div>
                  ) : (
                    <>
                      <label htmlFor="checkin-note" className="sr-only">
                        Optional check-in note
                      </label>
                      <input
                        id="checkin-note"
                        type="text"
                        value={checkInNote}
                        onChange={(e) => setCheckInNote(e.target.value)}
                        placeholder="Optional note on how it went..."
                        className="input-field bg-white text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleCheckIn('yes')}
                          className="btn-primary text-xs py-2"
                        >
                          Yes, I got help
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCheckIn('partly')}
                          className="btn-secondary text-xs py-2"
                        >
                          Partly
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCheckIn('no')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          No — Reopen routing
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="glass-card p-8 text-center text-sm text-slate-600">
                Select a request on the left or start a new support request.
              </div>
            )}
          </div>
          <SafetyNetLine className="lg:col-span-12" />
        </div>
      )}
    </div>
  );
}
