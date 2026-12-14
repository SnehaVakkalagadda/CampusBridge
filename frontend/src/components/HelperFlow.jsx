import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Copy,
  FastForward,
  HeartHandshake,
  MessageSquarePlus,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api } from '../api/client';
import SafetyNetLine from './SafetyNetLine';
import { useAuth } from '../context/AuthContext';

const NOTICED_CHIPS = [
  { id: 'withdrawn', label: 'Seems very low or withdrawn' },
  { id: 'hopelessness', label: 'Talked about hopelessness or not wanting to live' },
  { id: 'money_stress', label: 'Money / scholarship / fee stress' },
  { id: 'ragging', label: 'Being ragged or harassed' },
  { id: 'health', label: 'Health problem' },
  { id: 'other', label: 'Something else' },
];

export default function HelperFlow({ onStartOwnSupport, onClose }) {
  const { showToast, refreshNotifications } = useAuth();
  const [dangerNow, setDangerNow] = useState(null); // null | 'yes' | 'no' | 'unsure'
  const [noticed, setNoticed] = useState([]);
  const [note, setNote] = useState('');
  const [lang, setLang] = useState('en');
  const [guidancePayload, setGuidancePayload] = useState(null);
  const [loadingGuidance, setLoadingGuidance] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [urgentCallbackDone, setUrgentCallbackDone] = useState(null);
  const [consultResult, setConsultResult] = useState(null);
  const [imminentFromNote, setImminentFromNote] = useState(false);
  const [medEmergencyPanel, setMedEmergencyPanel] = useState(null);
  const [medEmergencyToggle, setMedEmergencyToggle] = useState(false);
  const [reminderSent, setReminderSent] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const trimmed = note.trim();
    if (!trimmed) {
      setMedEmergencyPanel(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.screenHelperNote(trimmed);
        if (res.safety?.level === 'imminent') {
          setImminentFromNote(true);
        }
        setMedEmergencyPanel(res.medical_emergency ? res.emergency_panel : null);
      } catch {
        // ignore transient check
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [note]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingGuidance(true);
      try {
        const res = await api.getHelperGuidance(lang);
        if (active) setGuidancePayload(res);
      } catch (err) {
        if (active) showToast(err.message, 'error');
      } finally {
        if (active) setLoadingGuidance(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [lang]);

  const toggleChip = (id) => {
    setNoticed((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const hasHopelessness = noticed.includes('hopelessness');
  const hasRagging = noticed.includes('ragging');
  const showUrgentPanel = dangerNow === 'yes' || hasHopelessness || imminentFromNote;

  const handleUrgentCallback = async () => {
    setSubmitting(true);
    try {
      const res = await api.submitHelperConsult({
        noticed: dangerNow === 'yes' ? ['immediate_danger'] : noticed,
        note_masked: note,
        urgent: true,
      });
      setUrgentCallbackDone(res.query);
      await refreshNotifications();
      showToast(`Urgent callback request ${res.query.ticket_code} sent to counsellors.`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConsultAdvice = async () => {
    setSubmitting(true);
    try {
      const res = await api.submitHelperConsult({
        noticed,
        note_masked: note,
        urgent: false,
      });
      setConsultResult(res);
      if (res.urgent_panel) {
        setImminentFromNote(true);
      }
      if (res.masked_note !== undefined && res.masked_note !== note) {
        setNote(res.masked_note);
      }
      await refreshNotifications();
      showToast(
        res.urgent_panel
          ? `Urgent support request ${res.query.ticket_code} created & counsellors notified.`
          : `Private consult ${res.query.ticket_code} created for you.`
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySupportLink = async () => {
    const shareUrl = `${window.location.origin}/get-support`;
    const shareMsg = `Hey, thinking of you. If things feel heavy or confusing, CampusBridge lets you reach campus support or counselling privately without repeating your story: ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(shareMsg);
      setCopiedLink(true);
      showToast('Friendly message and support link copied — nothing about your friend is pre-filled.');
    } catch {
      setCopiedLink(true);
      showToast(`Share this link: ${shareUrl}`, 'info');
    }
  };

  const handleRemind2Days = async (fastForward = false) => {
    try {
      await api.triggerHelperRemind();
      setReminderSent(true);
      await refreshNotifications();
      showToast(
        fastForward
          ? 'Fast-forwarded 2 days: Neutral notification "Checking in – how are you and your friend doing?" delivered.'
          : '2-day check-in reminder saved quietly to your notifications.'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const contacts = guidancePayload?.contacts || {
    tele_manas: { name: 'Tele-MANAS (24/7 National Helpline)', phone: '14416 / 1-800-891-4416' },
    campus_24x7: { name: '24/7 Crisis & Immediate Wellbeing Line', phone: 'Ext. 5555 (Demo)' },
    medical_centre: { name: 'Campus Medical Centre', phone: 'Ext. 4444 (Demo)', location: 'East Wing, Ground Floor' },
    anti_ragging: { name: 'National Anti-Ragging Helpline', phone: '1800-180-5522' },
  };
  const guide = guidancePayload?.guidance;
  const friendSlots = guidancePayload?.bring_friend_slots || [];

  const UrgentPanel = (
    <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-5 space-y-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-6 w-6 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h3 className="text-base font-extrabold text-rose-950">
            Right now: keep them safe and get human support immediately
          </h3>
          <p className="text-xs text-rose-900 leading-relaxed">
            Stay with your friend if it is safe for you to do so. Do not try to handle an immediate crisis alone.
            No record about your friend is created here — only your own callback request.
          </p>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl bg-white border border-rose-200 p-3">
          <div className="font-bold text-navy-900">{contacts.campus_24x7?.name}</div>
          <div className="font-extrabold text-rose-700 mt-0.5">{contacts.campus_24x7?.phone}</div>
        </div>
        <div className="rounded-xl bg-white border border-rose-200 p-3">
          <div className="font-bold text-navy-900">Tele-MANAS (24/7 Free)</div>
          <div className="font-extrabold text-rose-700 mt-0.5">{contacts.tele_manas?.phone}</div>
        </div>
        <div className="rounded-xl bg-white border border-rose-200 p-3">
          <div className="font-bold text-navy-900">Medical Emergency</div>
          <div className="font-extrabold text-rose-700 mt-0.5">{contacts.medical_centre?.phone}</div>
          <div className="text-[11px] text-slate-600">{contacts.medical_centre?.location}</div>
        </div>
      </div>

      {urgentCallbackDone ? (
        <div className="rounded-xl bg-white border border-emerald-300 p-3 text-xs font-bold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>
            Urgent callback request {urgentCallbackDone.ticket_code} sent to Campus Counsellors (no friend name stored).
          </span>
        </div>
      ) : (
        <button
          type="button"
          disabled={submitting}
          onClick={handleUrgentCallback}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
        >
          <PhoneCall className="h-4 w-4" aria-hidden="true" />
          {submitting ? 'Alerting counsellors...' : 'Request urgent callback for me'}
        </button>
      )}
    </div>
  );

  return (
    <div className="rounded-3xl border border-teal-200 bg-teal-50/40 p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white border border-teal-200 px-3 py-1 text-[11px] font-bold text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            Helper Privacy Rule · No record about your friend is stored
          </div>
          <h3 className="mt-2 text-lg font-extrabold text-navy-900">
            Supporting a friend or roommate safely
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-bold text-slate-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
          >
            Close Helper Guide
          </button>
        )}
      </div>

      {/* STEP 1: Danger check */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
          Step 1 · Immediate Safety Check
        </div>
        <p className="text-sm font-bold text-navy-900">Is your friend in danger right now?</p>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'yes', label: 'Yes — in danger right now' },
            { id: 'no', label: 'No' },
            { id: 'unsure', label: 'Not sure' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDangerNow(opt.id)}
              className={`rounded-xl px-4 py-2 text-xs font-bold border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                dangerNow === opt.id
                  ? opt.id === 'yes'
                    ? 'border-rose-700 bg-rose-700 text-white'
                    : 'border-navy-900 bg-navy-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Emergency – Call Now Panel (if medical emergency detected in note or health emergency check) */}
      {(medEmergencyPanel || medEmergencyToggle) && (
        <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-6 w-6 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-rose-950">
                {medEmergencyPanel?.title || 'Emergency – call now'}
              </h3>
              <p className="text-xs text-rose-900 leading-relaxed">
                {medEmergencyPanel?.message ||
                  'Stay with your friend if safe and call Campus Medical Centre or Ambulance directly right now. No form or queue is needed.'}
              </p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            {(
              medEmergencyPanel?.contacts || [
                { name: 'Campus Medical Centre (Demo)', phone: 'Ext. 4444 · +91-98450-11223 (Demo)', location: 'East Wing, Ground Floor' },
                { name: 'Campus Ambulance Dispatch (Demo)', phone: 'Ext. 4444 · +91-98450-99108 (Demo)', location: 'Medical Centre East Gate Bay' },
              ]
            ).map((c) => (
              <div key={c.name} className="rounded-xl bg-white border border-rose-200 p-3">
                <div className="font-bold text-navy-900">{c.name}</div>
                <div className="font-extrabold text-rose-700 mt-0.5">{c.phone}</div>
                <div className="text-[11px] text-slate-600">{c.location}</div>
              </div>
            ))}
          </div>
          {medEmergencyPanel?.out_of_hours_alternative && (
            <div className="rounded-xl bg-white border border-amber-200 p-2.5 text-[11px] text-slate-800">
              <strong>Out-of-hours:</strong> {medEmergencyPanel.out_of_hours_alternative}
            </div>
          )}
          <a
            href={medEmergencyPanel?.call_now_href || 'tel:+919845011223'}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-rose-800"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            Call now (Medical Centre Demo)
          </a>
        </div>
      )}

      {/* Urgent Panel (shown above everything if dangerNow === 'yes', or above guidance if hopelessness / imminent note) */}
      {showUrgentPanel && UrgentPanel}

      {/* Steps 2-6 appear when NOT immediate 'yes' */}
      {(dangerNow === 'no' || dangerNow === 'unsure') && (
        <div className="space-y-5">
          {/* STEP 2: What have you noticed? */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Step 2 · What have you noticed?
            </div>
            <div className="flex flex-wrap gap-2">
              {NOTICED_CHIPS.map((chip) => {
                const selected = noticed.includes(chip.id);
                return (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleChip(chip.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                      selected
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {hasRagging && (
              <div className="rounded-xl border border-purple-300 bg-purple-50 p-4 space-y-2 text-xs text-purple-950">
                <div className="flex items-center gap-2 font-extrabold">
                  <ShieldAlert className="h-4 w-4 text-purple-700" aria-hidden="true" />
                  Anti-Ragging &amp; Internal Complaints Support (1800-180-5522)
                </div>
                <p className="leading-relaxed">
                  Ragging or harassment cases go strictly to the Anti-Ragging / ICC Committee — never to senior mentors.
                  Your friend can choose to file when ready, and you may also report what you witnessed without putting their name in this note.
                </p>
                <div className="font-bold">
                  National Anti-Ragging Helpline: 1800-180-5522 · Campus ICC (Demo): Ext. 1088
                </div>
              </div>
            )}

            {noticed.includes('health') && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-rose-950">
                  Is it a medical emergency (fainted, bleeding, unconscious, or trouble breathing)?
                </span>
                <button
                  type="button"
                  onClick={() => setMedEmergencyToggle((v) => !v)}
                  className="rounded-lg bg-rose-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-800"
                >
                  {medEmergencyToggle ? 'Hide Emergency Call Panel' : 'Yes — Show Emergency Call Numbers'}
                </button>
              </div>
            )}

            <div>
              <label htmlFor="helper-note" className="block text-xs font-bold text-slate-800 mb-1">
                Optional private note (Please don&apos;t include your friend&apos;s name, roll number, or room)
              </label>
              <textarea
                id="helper-note"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Example: They have seemed exhausted for a week and mentioned fee stress. Phone numbers and names are automatically masked."
                className="input-field text-xs"
              />
            </div>
          </div>

          {/* STEP 3: How to talk to them (Static EN / HI / TE Guidance) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-teal-800">
                Step 3 · How to talk to them (Ask · Listen · Connect)
              </div>
              <div className="flex items-center gap-1.5">
                <label htmlFor="helper-guidance-lang" className="text-[11px] font-bold text-slate-600">
                  Language:
                </label>
                <select
                  id="helper-guidance-lang"
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                  <option value="te">Telugu (తెలుగు)</option>
                </select>
              </div>
            </div>

            {loadingGuidance || !guide ? (
              <p className="text-xs text-slate-500">Loading reviewed conversation guide...</p>
            ) : (
              <div className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-3">
                  {guide.ask_listen_connect?.map((card) => (
                    <div key={card.step} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
                      <div className="font-extrabold text-navy-900">{card.step}</div>
                      <p className="text-slate-700 leading-relaxed">{card.detail}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3.5 text-xs space-y-1.5">
                  <div className="font-bold text-teal-950">4 gentle ways to start the conversation:</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-800">
                    {guide.opening_lines?.map((line, i) => (
                      <li key={i}>&ldquo;{line}&rdquo;</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950 space-y-1">
                  {guide.key_reminders?.map((r, i) => (
                    <div key={i} className="font-semibold">• {r}</div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* STEP 4: Help them get help (3 options) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Step 4 · Help them get help (without taking over)
            </div>

            <div className="grid md:grid-cols-3 gap-3">
              {/* Option A */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-extrabold text-navy-900 flex items-center gap-1.5">
                    <Copy className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    Send them a support link
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Copies a kind message and link to Get Support with zero details pre-filled.
                  </p>
                </div>
                <button type="button" onClick={handleCopySupportLink} className="btn-secondary w-full text-xs">
                  {copiedLink ? 'Copied Support Link ✓' : 'Copy Support Link'}
                </button>
              </div>

              {/* Option B */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between gap-3 text-xs">
                <div className="space-y-1.5">
                  <div className="font-extrabold text-navy-900 flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    Go together
                  </div>
                  {friendSlots.length === 0 ? (
                    <p className="text-slate-600">Walk-in drop-in hours Mon–Sat · 4 PM – 5:30 PM (Wellness W-102).</p>
                  ) : (
                    <div className="space-y-1.5">
                      {friendSlots.slice(0, 2).map((s) => (
                        <div key={s.id} className="rounded-lg bg-white border border-teal-200 p-2">
                          <div className="font-bold text-navy-900 flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-teal-700" aria-hidden="true" />
                            {s.slot_date} · {s.slot_time}
                          </div>
                          <div className="text-[11px] font-semibold text-teal-800">{s.label}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <Link to="/wellbeing" className="btn-secondary w-full text-xs text-center">
                  View Companion Slots
                </Link>
              </div>

              {/* Option C */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-extrabold text-navy-900 flex items-center gap-1.5">
                    <MessageSquarePlus className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    Get advice for yourself
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Creates a confidential consult owned by you with Counselling (or ICC if ragging). Your friend stays unnamed.
                  </p>
                </div>
                {consultResult?.query ? (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-[11px] font-bold text-emerald-900">
                    Consult {consultResult.query.ticket_code} sent!
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConsultAdvice}
                    className="btn-primary w-full text-xs"
                  >
                    {submitting ? 'Sending...' : 'Request Private Consult'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* STEP 5 & 6: Look after yourself + 2-day check-in */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
              <div className="font-extrabold text-navy-900 flex items-center gap-1.5">
                <HeartHandshake className="h-4 w-4 text-teal-700" aria-hidden="true" />
                Step 5 · Look after yourself
              </div>
              <p className="text-slate-700 leading-relaxed">
                Supporting someone else can be heavy too. You deserve care for your own stress as well.
              </p>
              <button
                type="button"
                onClick={onStartOwnSupport}
                className="btn-secondary text-xs"
              >
                Start My Own Support Check
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
              <div className="font-extrabold text-navy-900 flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                Step 6 · Gentle 2-day reminder
              </div>
              <p className="text-slate-700 leading-relaxed">
                Want a quiet reminder in 2 days? It will simply say &ldquo;Checking in – how are you and your friend doing?&rdquo;.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleRemind2Days(false)}
                  className="btn-secondary text-xs"
                >
                  {reminderSent ? 'Reminder Set ✓' : 'Remind me in 2 days'}
                </button>
                <button
                  type="button"
                  onClick={() => handleRemind2Days(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100"
                >
                  <FastForward className="h-3 w-3" aria-hidden="true" />
                  Demo: Fast-forward 2 days
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {!showUrgentPanel && <SafetyNetLine />}
    </div>
  );
}
