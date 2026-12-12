import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Ambulance,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  HeartHandshake,
  Lock,
  MapPin,
  PhoneCall,
  Plus,
  Search,
  ShieldAlert,
  Stethoscope,
  UserRound,
  Video,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

const RISK_STYLES = {
  Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Moderate: 'bg-amber-50 text-amber-700 border-amber-200',
  High: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function WellbeingPage() {
  const { user, showToast, refreshNotifications } = useAuth();
  const [searchParams] = useSearchParams();
  const isCounsellor = user?.role === 'counsellor';
  const isMedical = user?.role === 'medical';

  const [tab, setTab] = useState(
    isMedical || (!isCounsellor && searchParams.get('tab') === 'medical') ? 'medical' : 'counselling'
  );
  const [counsellorTab, setCounsellorTab] = useState('slots'); // slots | caseload
  const [info, setInfo] = useState(null);
  const [slots, setSlots] = useState([]);
  const [caseload, setCaseload] = useState({ sessions: [], students: [] });
  const [caseSearch, setCaseSearch] = useState('');

  // Student booking modal
  const [bookingTarget, setBookingTarget] = useState(null);
  const [mode, setMode] = useState('online');
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');

  // Counsellor modals: Add Slot & Log Session / Care Plan
  const [showAddSlotModal, setShowAddSlotModal] = useState(false);
  const [newSlot, setNewSlot] = useState({
    slot_date: '2026-12-13',
    slot_time: '03:00 PM – 03:45 PM',
    mode: 'online',
  });

  const [showSessionModal, setShowSessionModal] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    student_id: '',
    appointment_id: null,
    session_date: '2026-12-11',
    reason_category: 'Exam Anxiety & Sleep',
    presenting_concern: '',
    observations: '',
    care_plan_prescribed: '',
    follow_up_recommended: '',
    risk_level: 'Low',
  });

  const loadData = async () => {
    try {
      const [wellInfo, slotList, caseData] = await Promise.all([
        api.getWellbeingInfo(),
        api.getWellbeingSlots('counselling'),
        isCounsellor ? api.getCounsellorCaseload() : Promise.resolve({ sessions: [], students: [] }),
      ]);
      setInfo(wellInfo);
      setSlots(slotList);
      setCaseload(caseData);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, [isCounsellor]);

  const handleBook = async (e) => {
    e.preventDefault();
    if (!bookingTarget) return;
    try {
      await api.bookSlot(bookingTarget.id, {
        mode,
        confidential_topic: topic,
        student_notes: notes,
      });
      setBookingTarget(null);
      setTopic('');
      setNotes('');
      await loadData();
      await refreshNotifications();
      showToast('Confidential appointment requested! Only you and the counsellor can view it.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleStatusChange = async (slotId, status) => {
    try {
      await api.updateSlotStatus(slotId, { status });
      await loadData();
      await refreshNotifications();
      showToast(`Appointment updated to ${status}.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddSlot = async (e) => {
    e.preventDefault();
    try {
      await api.addCounsellingSlot(newSlot);
      setShowAddSlotModal(false);
      await loadData();
      showToast('New counselling slot opened!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openLogSessionFromSlot = (slot) => {
    setSessionForm({
      student_id: String(slot.student_id || ''),
      appointment_id: slot.id,
      session_date: slot.slot_date,
      reason_category: 'Exam Anxiety & Sleep',
      presenting_concern: slot.confidential_topic || '',
      observations: '',
      care_plan_prescribed: '',
      follow_up_recommended: 'Follow-up check-in in 7 days',
      risk_level: 'Low',
    });
    setShowSessionModal(true);
  };

  const handleSaveSession = async (e) => {
    e.preventDefault();
    try {
      await api.createCounsellingSession({
        ...sessionForm,
        student_id: Number(sessionForm.student_id),
      });
      setShowSessionModal(false);
      setSessionForm({
        student_id: '',
        appointment_id: null,
        session_date: '2026-12-11',
        reason_category: 'Exam Anxiety & Sleep',
        presenting_concern: '',
        observations: '',
        care_plan_prescribed: '',
        follow_up_recommended: '',
        risk_level: 'Low',
      });
      await loadData();
      showToast('Confidential session record & care plan saved for future diagnosis.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const myBookings = slots.filter((s) => s.is_mine && s.status !== 'available');
  const filteredSessions = caseload.sessions.filter((s) =>
    `${s.student_name} ${s.reason_category} ${s.presenting_concern} ${s.care_plan_prescribed}`
      .toLowerCase()
      .includes(caseSearch.toLowerCase())
  );

  // COUNSELLOR DEDICATED WORKSPACE (No General Medical & First-Aid tab)
  if (isCounsellor) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-navy-900">
              Counsellor Workspace · Appointments &amp; Case Tracker
            </h1>
            <p className="text-sm text-slate-600">
              Manage confidential student sessions, open capacity slots, and maintain longitudinal care plans for continuity of diagnosis.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setShowAddSlotModal(true)} className="btn-secondary text-xs">
              <Plus className="h-4 w-4" />
              Open New Slot
            </button>
            <button
              onClick={() => {
                setSessionForm((prev) => ({
                  ...prev,
                  student_id: caseload.students[0] ? String(caseload.students[0].id) : '',
                  appointment_id: null,
                }));
                setShowSessionModal(true);
              }}
              className="btn-primary text-xs"
            >
              <ClipboardList className="h-4 w-4" />
              Log Session &amp; Care Plan
            </button>
          </div>
        </div>

        {/* Strict Confidentiality Notice */}
        <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 flex items-start gap-3 text-xs text-teal-950">
          <Lock className="h-4 w-4 text-teal-700 mt-0.5 shrink-0" />
          <div>
            <strong>Counsellor-Only Clinical Boundary:</strong> Student session histories, presenting
            reasons, and prescribed care plans here are visible exclusively to licensed Campus Counsellors
            — never to faculty, accounts, or administrators.
          </div>
        </div>

        {/* Counsellor Tabs */}
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
          <button
            onClick={() => setCounsellorTab('slots')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              counsellorTab === 'slots' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Appointments &amp; Slots ({slots.length})
          </button>
          <button
            onClick={() => setCounsellorTab('caseload')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              counsellorTab === 'caseload' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Student Case Tracker &amp; Care Plans ({caseload.sessions.length})
          </button>
        </div>

        {counsellorTab === 'slots' ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {slots.map((slot) => (
              <div key={slot.id} className="glass-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-navy-900">
                      <Calendar className="h-3.5 w-3.5 text-teal-600" />
                      {slot.slot_date}
                    </span>
                    <StatusBadge status={slot.status} />
                  </div>
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-navy-900">
                    <Clock className="h-4 w-4 text-slate-400" />
                    {slot.slot_time}
                  </div>
                  <div className="text-xs text-slate-600 capitalize">
                    Mode: <strong>{slot.mode.replace('_', ' ')}</strong> · {slot.location_or_link}
                  </div>

                  {slot.status !== 'available' && (
                    <div className="rounded-xl bg-teal-50 border border-teal-200 p-3 text-xs space-y-1">
                      <div className="font-bold text-teal-900">Student: {slot.student_name}</div>
                      <div>Reason: {slot.confidential_topic}</div>
                      {slot.student_notes && <div className="text-slate-600">Note: {slot.student_notes}</div>}
                    </div>
                  )}
                </div>

                {slot.status === 'requested' && (
                  <button
                    onClick={() => handleStatusChange(slot.id, 'confirmed')}
                    className="btn-primary w-full text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Confirm Appointment
                  </button>
                )}

                {slot.status === 'confirmed' && (
                  <button
                    onClick={() => openLogSessionFromSlot(slot)}
                    className="btn-navy w-full text-xs"
                  >
                    <ClipboardList className="h-4 w-4" />
                    Complete &amp; Log Care Plan
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="glass-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={caseSearch}
                  onChange={(e) => setCaseSearch(e.target.value)}
                  placeholder="Search student, reason (anxiety, sleep), or care plan..."
                  className="input-field pl-9 py-2 text-xs"
                />
              </div>
              <span className="text-xs text-slate-500">
                Showing {filteredSessions.length} confidential session record(s)
              </span>
            </div>

            <div className="space-y-4">
              {filteredSessions.map((s) => (
                <div key={s.id} className="glass-card p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-extrabold text-navy-900">{s.student_name}</span>
                        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                          {s.reason_category}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            RISK_STYLES[s.risk_level] || RISK_STYLES.Low
                          }`}
                        >
                          {s.risk_level} Risk
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {s.student_meta} · Session Date: <strong>{s.session_date}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                      <div className="font-bold text-navy-900">Why Student Sought Support &amp; Observations</div>
                      <p className="text-slate-700 leading-relaxed">{s.presenting_concern}</p>
                      {s.observations && (
                        <p className="text-slate-500 italic pt-1">Observations: {s.observations}</p>
                      )}
                    </div>
                    <div className="rounded-xl bg-teal-50/60 border border-teal-200 p-3.5 space-y-1">
                      <div className="font-bold text-teal-900">Prescribed Care Plan / Guidance</div>
                      <p className="text-slate-800 leading-relaxed">{s.care_plan_prescribed}</p>
                      {s.follow_up_recommended && (
                        <div className="pt-1 font-semibold text-teal-800">
                          Follow-up: {s.follow_up_recommended}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Open New Counselling Slot Modal */}
        {showAddSlotModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
            <div className="glass-card max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-navy-900">Open New Counselling Slot</h3>
                <button onClick={() => setShowAddSlotModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleAddSlot} className="space-y-3">
                <input
                  type="date"
                  required
                  value={newSlot.slot_date}
                  onChange={(e) => setNewSlot({ ...newSlot, slot_date: e.target.value })}
                  className="input-field"
                />
                <input
                  type="text"
                  required
                  placeholder="Time Window (e.g. 03:00 PM – 03:45 PM)"
                  value={newSlot.slot_time}
                  onChange={(e) => setNewSlot({ ...newSlot, slot_time: e.target.value })}
                  className="input-field"
                />
                <select
                  value={newSlot.mode}
                  onChange={(e) => setNewSlot({ ...newSlot, mode: e.target.value })}
                  className="input-field"
                >
                  <option value="online">Online Tele-Counselling</option>
                  <option value="in_person">In-Person (Room W-102)</option>
                </select>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowAddSlotModal(false)} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Publish Slot
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Log Session & Care Plan Modal */}
        {showSessionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
            <div className="glass-card max-w-lg w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-navy-900">
                  Log Confidential Session &amp; Care Plan
                </h3>
                <button onClick={() => setShowSessionModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleSaveSession} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <select
                    required
                    value={sessionForm.student_id}
                    onChange={(e) => setSessionForm({ ...sessionForm, student_id: e.target.value })}
                    className="input-field"
                  >
                    <option value="">Select Student...</option>
                    {caseload.students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.full_name} ({st.roll_number})
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    required
                    value={sessionForm.session_date}
                    onChange={(e) => setSessionForm({ ...sessionForm, session_date: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={sessionForm.reason_category}
                    onChange={(e) => setSessionForm({ ...sessionForm, reason_category: e.target.value })}
                    className="input-field"
                  >
                    <option value="Exam Anxiety & Sleep">Exam Anxiety &amp; Sleep</option>
                    <option value="Campus Adjustment">Campus Adjustment</option>
                    <option value="Academic Burnout">Academic Burnout</option>
                    <option value="Personal / Family Stress">Personal / Family Stress</option>
                    <option value="Peer / Relationship Stress">Peer / Relationship Stress</option>
                  </select>
                  <select
                    value={sessionForm.risk_level}
                    onChange={(e) => setSessionForm({ ...sessionForm, risk_level: e.target.value })}
                    className="input-field"
                  >
                    <option value="Low">Low Risk</option>
                    <option value="Moderate">Moderate Risk</option>
                    <option value="High">High Risk (Priority Follow-up)</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  minLength={4}
                  placeholder="Why the student sought counselling (presenting concern)..."
                  value={sessionForm.presenting_concern}
                  onChange={(e) => setSessionForm({ ...sessionForm, presenting_concern: e.target.value })}
                  className="input-field"
                />
                <input
                  type="text"
                  placeholder="Clinical observations (optional)"
                  value={sessionForm.observations}
                  onChange={(e) => setSessionForm({ ...sessionForm, observations: e.target.value })}
                  className="input-field"
                />
                <textarea
                  rows={3}
                  required
                  minLength={4}
                  placeholder="Prescribed care plan, coping techniques, or specialist referral..."
                  value={sessionForm.care_plan_prescribed}
                  onChange={(e) => setSessionForm({ ...sessionForm, care_plan_prescribed: e.target.value })}
                  className="input-field"
                />
                <input
                  type="text"
                  placeholder="Recommended follow-up (e.g. Check-in in 7 days)"
                  value={sessionForm.follow_up_recommended}
                  onChange={(e) => setSessionForm({ ...sessionForm, follow_up_recommended: e.target.value })}
                  className="input-field"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowSessionModal(false)} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Save Confidential Record
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // STUDENT & MENTOR VIEW (Both Counselling Slots AND Walk-in General Medical Roster & Ambulance)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900">
          Mental Wellbeing &amp; Medical Support
        </h1>
        <p className="text-sm text-slate-600">
          Confidential Counselling slots for mental wellbeing, and immediate walk-in shift doctor, nurse &amp; ambulance contacts for general medical care.
        </p>
      </div>

      {/* Urgent Human Support Banner */}
      <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-extrabold text-rose-900">
          <ShieldAlert className="h-5 w-5 text-rose-600" />
          Urgent Human Support &amp; Emergency Contacts (Bypasses Booking Queues)
        </div>
        <div className="grid md:grid-cols-3 gap-3">
          {info?.emergency_contacts?.map((ec) => (
            <div key={ec.title} className="rounded-xl bg-white border border-rose-200/80 p-3.5 space-y-1">
              <div className="text-xs font-bold text-navy-900">{ec.title}</div>
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-rose-700">
                <PhoneCall className="h-3.5 w-3.5" />
                {ec.phone}
              </div>
              <p className="text-[11px] text-slate-600">{ec.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Separate Sections Toggle */}
      <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
        <button
          onClick={() => setTab('counselling')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition ${
            tab === 'counselling' ? 'bg-teal-600 text-white' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          <HeartHandshake className="h-4 w-4" />
          Mental Health Counselling (Book Slots)
        </button>
        <button
          onClick={() => setTab('medical')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition ${
            tab === 'medical' ? 'bg-sky-700 text-white' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          <Stethoscope className="h-4 w-4" />
          General Medical &amp; First-Aid (Shift &amp; Ambulance)
        </button>
      </div>

      {info && (
        <div className="glass-card p-5 grid md:grid-cols-12 gap-4 items-center bg-teal-50/40 border-teal-200/80">
          <div className="md:col-span-8 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Lock className="h-4 w-4 text-teal-600" />
              {tab === 'counselling'
                ? 'Campus Counselling Centre · Strictly Confidential'
                : 'Campus Medical Centre · Walk-In Care (No Slot Required)'}
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              {tab === 'counselling'
                ? info.counselling_service.privacy_promise
                : info.medical_service.privacy_promise}
            </p>
          </div>
          <div className="md:col-span-4 rounded-xl bg-white border border-slate-200 p-3.5 text-xs space-y-1">
            <div className="font-bold text-navy-900">
              {tab === 'counselling'
                ? info.counselling_service.location
                : info.medical_service.location}
            </div>
            <div className="text-slate-600">
              {tab === 'counselling'
                ? info.counselling_service.hours
                : info.medical_service.hours}
            </div>
          </div>
        </div>
      )}

      {tab === 'counselling' ? (
        <>
          {myBookings.length > 0 && (
            <section className="glass-card p-5 space-y-3">
              <h2 className="text-base font-bold text-navy-900">Your Private Counselling Appointments</h2>
              <div className="grid md:grid-cols-2 gap-3">
                {myBookings.map((b) => (
                  <div key={b.id} className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-navy-900">
                        {b.slot_date} · {b.slot_time}
                      </span>
                      <StatusBadge status={b.status} />
                    </div>
                    <div className="text-xs text-slate-700">
                      With <strong>{b.staff_name}</strong> · Mode:{' '}
                      <strong className="capitalize">{b.mode.replace('_', ' ')}</strong>
                    </div>
                    <div className="text-xs text-teal-800 font-medium">{b.location_or_link}</div>
                    {b.status === 'requested' && (
                      <button
                        onClick={() => handleStatusChange(b.id, 'cancelled')}
                        className="text-xs font-semibold text-rose-600 hover:underline"
                      >
                        Cancel Request
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-base font-bold text-navy-900">Available Counselling Time Slots</h2>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {slots.map((slot) => (
                <div key={slot.id} className="glass-card p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-navy-900">
                        <Calendar className="h-3.5 w-3.5 text-teal-600" />
                        {slot.slot_date}
                      </span>
                      <StatusBadge status={slot.status} />
                    </div>
                    <div className="flex items-center gap-1.5 text-sm font-extrabold text-navy-900">
                      <Clock className="h-4 w-4 text-slate-400" />
                      {slot.slot_time}
                    </div>
                    <div className="text-xs text-slate-600">
                      <strong>{slot.staff_name}</strong> · {slot.staff_designation}
                    </div>
                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                      <Video className="h-3.5 w-3.5 text-teal-600" />
                      Supports Online or In-Person
                    </div>
                  </div>
                  {slot.status === 'available' && (
                    <button
                      onClick={() => {
                        setBookingTarget(slot);
                        setMode(slot.mode || 'online');
                      }}
                      className="btn-primary w-full text-xs"
                    >
                      Request Private Slot
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <div className="space-y-6">
          {info?.medical_service?.ambulance && (
            <div className="rounded-2xl border-2 border-rose-300 bg-white p-5 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
                  <Ambulance className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2">
                    <span className="text-base font-extrabold text-navy-900">
                      24/7 Campus Ambulance Service
                    </span>
                    <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      Immediate Dispatch
                    </span>
                  </div>
                  <div className="text-xs text-slate-700">
                    <strong>Driver:</strong> {info.medical_service.ambulance.driver_name} ·{' '}
                    <strong>Vehicle:</strong> {info.medical_service.ambulance.vehicle_number}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                    {info.medical_service.ambulance.pickup_bay}
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-center shrink-0">
                <div className="text-[11px] font-bold uppercase text-rose-700">Call Driver / Desk</div>
                <div className="text-sm font-extrabold text-rose-900 mt-0.5">
                  {info.medical_service.ambulance.phone}
                </div>
              </div>
            </div>
          )}

          <section className="space-y-3">
            <h2 className="text-base font-bold text-navy-900">
              On-Duty Medical Doctors &amp; Shift Nurses
            </h2>
            <div className="grid md:grid-cols-2 gap-4">
              {info?.medical_service?.duty_roster?.map((staff) => (
                <div key={staff.name} className="glass-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700 border border-sky-200">
                        <UserRound className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-sm font-extrabold text-navy-900">{staff.name}</div>
                        <div className="text-xs font-semibold text-sky-700">{staff.role}</div>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                        staff.status === 'On Duty Now'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {staff.status}
                    </span>
                  </div>
                  <div className="space-y-1 text-xs text-slate-600 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>{staff.shift}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>{staff.location}</span>
                    </div>
                    <div className="flex items-center gap-2 font-semibold text-navy-900">
                      <PhoneCall className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                      <span>{staff.contact}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {bookingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-navy-900">
                Request Confidential Counselling Slot
              </h3>
              <button onClick={() => setBookingTarget(null)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
              <strong>{bookingTarget.slot_date}</strong> · {bookingTarget.slot_time} with{' '}
              <strong>{bookingTarget.staff_name}</strong>
            </div>
            <form onSubmit={handleBook} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Preferred Mode
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('online')}
                    className={`rounded-xl border p-2.5 text-xs font-bold transition ${
                      mode === 'online'
                        ? 'border-teal-600 bg-teal-50 text-teal-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Online (Private Video)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('in_person')}
                    className={`rounded-xl border p-2.5 text-xs font-bold transition ${
                      mode === 'in_person'
                        ? 'border-teal-600 bg-teal-50 text-teal-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    In-Person (Private Room)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Brief Topic (Visible only to {bookingTarget.staff_name})
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Exam stress, feeling overwhelmed, family pressure"
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Optional Note
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Anything else you'd like them to know beforehand..."
                  className="input-field"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setBookingTarget(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Confirm Slot Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
