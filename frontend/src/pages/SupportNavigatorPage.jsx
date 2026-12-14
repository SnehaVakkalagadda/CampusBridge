import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { api } from '../api/client';
import QuickExitButton from '../components/QuickExitButton';
import SafetyNetLine from '../components/SafetyNetLine';
import { useAuth } from '../context/AuthContext';

export default function SupportNavigatorPage() {
  const { user, showToast, refreshNotifications } = useAuth();
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [simulateOffline, setSimulateOffline] = useState(false);

  const [contactMethod, setContactMethod] = useState('chat'); // chat | callback | walkin
  const [timing, setTiming] = useState('asap'); // asap | slot
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [callbackPhone, setCallbackPhone] = useState(user?.phone || '');
  const [note, setNote] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const loadInfo = async (offlineFlag = simulateOffline) => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await api.getNavigatorInfo(offlineFlag);
      setInfo(data);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load navigator availability.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInfo(simulateOffline);
  }, [simulateOffline]);

  useEffect(() => {
    if (user?.phone && !callbackPhone) {
      setCallbackPhone(user.phone);
    }
  }, [user?.phone]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        contact_method: contactMethod,
        timing: timing === 'slot' && selectedSlotId ? `slot:${selectedSlotId}` : 'asap',
        slot_id: timing === 'slot' && selectedSlotId ? Number(selectedSlotId) : null,
        callback_phone: contactMethod === 'callback' ? callbackPhone : '',
        note: note.trim(),
        is_anonymous: isAnonymous,
      };
      const res = await api.createNavigatorRequest(payload);
      setResult(res);
      await refreshNotifications();
      showToast(
        res.safety_override
          ? 'Immediate care request sent to Campus Counsellors.'
          : res.confirmation
      );
    } catch (err) {
      showToast(err?.message || 'Could not submit request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const slots = Array.isArray(info?.slots) ? info.slots : [];
  const crisisContacts = Array.isArray(info?.crisis_contacts)
    ? info.crisis_contacts
    : [
        { name: 'Tele-MANAS (24/7 National Helpline)', phone: '14416 / 1-800-891-4416' },
        { name: 'Campus 24/7 Crisis & Counselling Line (Demo)', phone: 'Ext. 5555 · +91-80-4000-5555' },
      ];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Talk to a Student Support Navigator
          </h1>
          <p className="mt-1 text-sm text-slate-700">
            A real person who helps you find the right service. You don&apos;t need to explain which office.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/get-support" className="btn-secondary text-xs py-2">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Get Support
          </Link>
          <QuickExitButton />
        </div>
      </div>

      {/* Loading / Error State */}
      {loading && (
        <div className="glass-card p-6 text-sm text-slate-600 flex items-center gap-2">
          <RefreshCw className="h-4 w-4 animate-spin text-teal-600" aria-hidden="true" />
          Loading Student Support Navigator hours and slots...
        </div>
      )}

      {!loading && loadError && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-5 space-y-3 text-xs text-rose-950">
          <div className="font-bold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-700" aria-hidden="true" />
            {loadError}
          </div>
          <button type="button" onClick={() => loadInfo(simulateOffline)} className="btn-secondary text-xs">
            Retry
          </button>
        </div>
      )}

      {/* Availability Card */}
      {!loading && info && (
        <div
          className={`rounded-2xl border p-5 space-y-3 ${
            info.is_online ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50/70'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                  info.is_online ? 'bg-emerald-700 text-white' : 'bg-amber-800 text-white'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${info.is_online ? 'bg-emerald-200' : 'bg-amber-200'}`} />
                {info.status_label}
              </span>
              <span className="text-xs font-semibold text-slate-700">
                Hours: {info.service?.hours}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSimulateOffline((v) => !v)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
            >
              {simulateOffline ? 'Demo: Switch to Online View' : 'Demo: Preview Offline State'}
            </button>
          </div>

          <div className="text-xs text-slate-700 flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              {info.service?.location}
            </span>
            <span className="inline-flex items-center gap-1">
              <PhoneCall className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              {info.service?.contact_channel}
            </span>
          </div>

          {!info.is_online && (
            <div className="rounded-xl border border-rose-200 bg-white p-4 space-y-2">
              <div className="text-xs font-extrabold text-rose-900">
                Navigator desk is currently offline — 24/7 urgent contacts are always open:
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                {crisisContacts.map((c) => (
                  <div key={c.name} className="rounded-lg border border-rose-200 bg-rose-50/50 p-2.5">
                    <div className="font-bold text-navy-900">{c.name}</div>
                    <div className="font-extrabold text-rose-800 mt-0.5">{c.phone}</div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-600">
                You can still leave a request below and a navigator will follow up as soon as the desk opens.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Result State: Urgent Crisis Panel OR Confirmation */}
      {result?.safety_override ? (
        <div className="rounded-3xl border-2 border-rose-400 bg-rose-50 p-6 space-y-4 shadow-card">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-6 w-6 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-extrabold text-rose-950">
                Immediate confidential care is here right now
              </h2>
              <p className="text-sm text-rose-900 mt-1">
                We&apos;ve prioritised your request ({result.query?.ticket_code}) directly to Campus Counsellors for same-day human support.
              </p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            {(result.crisis_contacts || crisisContacts).map((c) => (
              <div key={c.name} className="rounded-xl bg-white border border-rose-200 p-3.5">
                <div className="font-bold text-navy-900">{c.name}</div>
                <div className="font-extrabold text-rose-700 mt-0.5">{c.phone}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/ask-privately" className="btn-primary text-xs">
              View My Requests
            </Link>
            <QuickExitButton />
          </div>
        </div>
      ) : result ? (
        <div className="glass-card p-6 space-y-4 border-emerald-200 bg-emerald-50/40">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-navy-900">
                {result.confirmation}
              </h2>
              <p className="text-xs text-slate-700">
                Reference: <strong className="font-mono">{result.query?.ticket_code}</strong> · Identity shown to navigator:{' '}
                <strong>{result.query?.is_anonymous ? 'Private Campus Alias' : user?.full_name}</strong>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/ask-privately" className="btn-primary text-xs">
              View in My Requests
            </Link>
            <Link to="/get-support" className="btn-secondary text-xs">
              Back to Get Support
            </Link>
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setNote('');
              }}
              className="btn-secondary text-xs"
            >
              Send Another Message
            </button>
          </div>
          <SafetyNetLine />
        </div>
      ) : (
        /* Navigator Request Form */
        <form onSubmit={handleSubmit} className="glass-card p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-navy-900 flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
              Choose how you&apos;d like to connect
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Tell it once
            </span>
          </div>

          {/* Contact Method Radio */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-bold text-slate-800 mb-1.5">Preferred Contact Method</legend>
            <div className="grid sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'chat',
                  label: 'In-app chat',
                  desc: 'Private message thread inside CampusBridge.',
                  icon: MessageCircle,
                },
                {
                  id: 'callback',
                  label: 'Callback',
                  desc: 'Navigator calls your phone at your chosen time.',
                  icon: PhoneCall,
                },
                {
                  id: 'walkin',
                  label: 'Walk-in desk',
                  desc: `${info?.service?.location || 'Admin Block Ground Foyer Desk'} (${info?.service?.hours || 'Mon–Sat · 9 AM – 6 PM'})`,
                  icon: MapPin,
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = contactMethod === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`rounded-2xl border p-3.5 cursor-pointer transition space-y-1 ${
                      active
                        ? 'border-teal-600 bg-teal-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="contact_method"
                        value={opt.id}
                        checked={active}
                        onChange={(e) => setContactMethod(e.target.value)}
                        className="accent-teal-600"
                      />
                      <Icon className="h-4 w-4 text-teal-700" aria-hidden="true" />
                      <span className="text-xs font-extrabold text-navy-900">{opt.label}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 pl-6 leading-relaxed">{opt.desc}</p>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Callback Phone if Callback selected */}
          {contactMethod === 'callback' && (
            <div>
              <label htmlFor="navigator-phone" className="block text-xs font-bold text-slate-800 mb-1">
                Callback Phone Number (prefilled from your profile, editable)
              </label>
              <input
                id="navigator-phone"
                type="tel"
                required
                value={callbackPhone}
                onChange={(e) => setCallbackPhone(e.target.value)}
                placeholder="+91-98XXX-XXXXX"
                className="input-field max-w-sm"
              />
            </div>
          )}

          {/* Timing: ASAP or Slot */}
          <div className="space-y-2.5">
            <span className="block text-xs font-bold text-slate-800">Timing</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTiming('asap')}
                className={`rounded-xl px-4 py-2 text-xs font-bold border transition ${
                  timing === 'asap'
                    ? 'border-navy-900 bg-navy-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Clock className="h-3.5 w-3.5 inline mr-1.5" aria-hidden="true" />
                ASAP (Next available slot / within 1 working day)
              </button>
              <button
                type="button"
                onClick={() => setTiming('slot')}
                className={`rounded-xl px-4 py-2 text-xs font-bold border transition ${
                  timing === 'slot'
                    ? 'border-navy-900 bg-navy-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Calendar className="h-3.5 w-3.5 inline mr-1.5" aria-hidden="true" />
                Pick a Time Slot ({slots.length} open)
              </button>
            </div>

            {timing === 'slot' && (
              <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                {slots.length === 0 ? (
                  <p className="text-xs text-slate-500">No individual slots open — choose ASAP above.</p>
                ) : (
                  slots.map((s) => (
                    <label
                      key={s.id}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs cursor-pointer ${
                        String(selectedSlotId) === String(s.id)
                          ? 'border-teal-600 bg-teal-50/70'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="nav_slot"
                        value={s.id}
                        checked={String(selectedSlotId) === String(s.id)}
                        onChange={(e) => setSelectedSlotId(e.target.value)}
                        className="mt-0.5 accent-teal-600"
                      />
                      <div>
                        <div className="font-bold text-navy-900">
                          {s.slot_date} · {s.slot_time}
                        </div>
                        <div className="text-[11px] text-slate-600">{s.location_or_link}</div>
                      </div>
                    </label>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Optional Note (max 500 chars) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="navigator-note" className="text-xs font-bold text-slate-800">
                Optional brief note (you do not need to name departments)
              </label>
              <span className="text-[11px] text-slate-500">{note.length}/500</span>
            </div>
            <textarea
              id="navigator-note"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional: tell us in a line or two what would help you feel supported..."
              className="input-field"
            />
          </div>

          {/* Keep me anonymous toggle */}
          <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-navy-900">
              <Lock className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
              <div>
                <span className="font-bold">Keep me anonymous to the navigator</span>
                <p className="text-[11px] text-slate-600">
                  {isAnonymous
                    ? 'The navigator sees a private per-request alias instead of your real name.'
                    : 'Your name will be shown so the navigator can address you personally.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isAnonymous}
              aria-label="Keep me anonymous to the navigator"
              onClick={() => setIsAnonymous((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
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

          <button
            type="submit"
            disabled={submitting || (timing === 'slot' && slots.length > 0 && !selectedSlotId)}
            className="btn-primary py-3 px-6"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Connecting...' : 'Request Support Navigator'}
          </button>
        </form>
      )}
    </div>
  );
}
