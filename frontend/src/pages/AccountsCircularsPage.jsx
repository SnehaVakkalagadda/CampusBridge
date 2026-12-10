import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  FileText,
  Megaphone,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const ALERT_TEMPLATES = [
  {
    label: 'Scholarship Application Window',
    alert_kind: 'scholarship',
    title: 'Scholarship Renewal & Biometric Verification Open',
    message:
      'Submit income certificate & bonafide copy at Accounts Counter 3 before Dec 20 to avoid hold on fee reimbursement.',
    link_path: '/events',
  },
  {
    label: 'Fee Deadline & Late-Fee Waiver',
    alert_kind: 'fee_deadline',
    title: 'Semester Tuition Fee Deadline & Reimbursement Hold Notice',
    message:
      'Tuition fee without late fine is due by the 15th. Students with verified ePass status automatically receive a late-fine hold.',
    link_path: '/assistant',
  },
  {
    label: 'Fee Installment / Concession Desk',
    alert_kind: 'concession',
    title: 'Fee Installment & Merit Concession Applications Open',
    message:
      'Need installment flexibility or merit concession? Submit a private query to Accounts & Fees for confidential review.',
    link_path: '/ask-privately',
  },
];

export default function AccountsCircularsPage() {
  const { showToast } = useAuth();
  const [circulars, setCirculars] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [accChecklists, setAccChecklists] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);

  const [newDoc, setNewDoc] = useState({
    title: '',
    category_slug: 'fees',
    source_code: 'Circular FIN-2026 §',
    keywords: '',
    summary: '',
    official_url_label: 'Official Accounts & Scholarship Circular',
    notify_students: true,
  });

  const [alertForm, setAlertForm] = useState({
    title: '',
    message: '',
    alert_kind: 'scholarship',
    link_path: '/events',
  });
  const [sendingAlert, setSendingAlert] = useState(false);

  const loadData = async () => {
    try {
      const [circs, bcasts, chks] = await Promise.all([
        api.getFeeCirculars(),
        api.getFeeBroadcasts(),
        api.getOfficeChecklists('ACC'),
      ]);
      setCirculars(circs);
      setBroadcasts(bcasts);
      setAccChecklists(chks);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateCircular = async (e) => {
    e.preventDefault();
    try {
      const res = await api.createFeeCircular(newDoc);
      setShowCreateModal(false);
      setNewDoc({
        title: '',
        category_slug: 'fees',
        source_code: 'Circular FIN-2026 §',
        keywords: '',
        summary: '',
        official_url_label: 'Official Accounts & Scholarship Circular',
        notify_students: true,
      });
      await loadData();
      showToast(
        res.notified_count > 0
          ? `Circular published & ${res.notified_count} students notified!`
          : 'Circular published to AI Triage & Info Search!'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateCircular = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      await api.updateFeeCircular(editTarget.id, {
        title: editTarget.title,
        category_slug: editTarget.category_slug,
        source_code: editTarget.source_code,
        keywords: editTarget.keywords,
        summary: editTarget.summary,
        official_url_label: editTarget.official_url_label,
      });
      setEditTarget(null);
      await loadData();
      showToast('Circular updated! Student AI Triage & search now use the updated policy.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteCircular = async (id) => {
    try {
      await api.deleteFeeCircular(id);
      await loadData();
      showToast('Circular removed.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSendAlert = async (e) => {
    e.preventDefault();
    setSendingAlert(true);
    try {
      const res = await api.sendFeeAlert(alertForm);
      setAlertForm({ title: '', message: '', alert_kind: 'scholarship', link_path: '/events' });
      await loadData();
      showToast(`Notification sent to ${res.recipients_count} student(s)!`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSendingAlert(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Fees, Scholarships &amp; Circulars Desk
          </h1>
          <p className="text-sm text-slate-600">
            Publish or update fee/scholarship circulars (used live by student AI Triage) and send proactive student alerts.
          </p>
        </div>
        <button onClick={() => setShowCreateModal(true)} className="btn-primary shrink-0">
          <Plus className="h-4 w-4" />
          Publish New Circular
        </button>
      </div>

      {/* Info Banner */}
      <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 flex items-start gap-3 text-xs text-teal-950">
        <Sparkles className="h-4 w-4 text-teal-700 mt-0.5 shrink-0" />
        <div>
          <strong>Live Self-Service Sync:</strong> Every fee &amp; scholarship circular you publish or
          update here immediately becomes the official source cited by the student{' '}
          <strong>AI Triage Assistant</strong> and <strong>Approved Info Search</strong> — reducing repeated fee counter queries.
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Fee & Scholarship Circulars Management */}
        <div className="lg:col-span-7 glass-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-teal-600" />
            <h2 className="text-base font-bold text-navy-900">
              Official Fee &amp; Scholarship Circulars ({circulars.length})
            </h2>
          </div>

          {loading ? (
            <div className="h-40 rounded-xl bg-slate-100 animate-pulse" />
          ) : circulars.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              No fee or scholarship circulars published yet.
            </div>
          ) : (
            <div className="space-y-3">
              {circulars.map((doc) => (
                <div key={doc.id} className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 uppercase">
                          {doc.category_slug}
                        </span>
                        <span className="text-xs font-mono font-bold text-teal-700">
                          {doc.source_code}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-extrabold text-navy-900">{doc.title}</h3>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setEditTarget({ ...doc })}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3 w-3" />
                        Update
                      </button>
                      <button
                        onClick={() => handleDeleteCircular(doc.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">{doc.summary}</p>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <span>Keywords: {doc.keywords}</span>
                    <span>Verified: {doc.last_verified}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Send Scholarship & Fee Alerts + Recent Broadcasts */}
        <div className="lg:col-span-5 space-y-5">
          <div className="glass-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-amber-600" />
              <div>
                <h2 className="text-base font-bold text-navy-900">
                  Send Student Fee / Scholarship Alert
                </h2>
                <p className="text-xs text-slate-500">
                  Notify all students about scholarship windows, fee deadlines, or concessions.
                </p>
              </div>
            </div>

            {/* 1-click quick templates */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Quick Templates
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ALERT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() =>
                      setAlertForm({
                        title: tpl.title,
                        message: tpl.message,
                        alert_kind: tpl.alert_kind,
                        link_path: tpl.link_path,
                      })
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-300 hover:bg-teal-50"
                  >
                    + {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSendAlert} className="space-y-3">
              <select
                value={alertForm.alert_kind}
                onChange={(e) => setAlertForm({ ...alertForm, alert_kind: e.target.value })}
                className="input-field text-xs"
              >
                <option value="scholarship">Scholarship Application / Renewal Alert</option>
                <option value="fee_deadline">Tuition Fee Deadline Reminder</option>
                <option value="reimbursement">ePass / Reimbursement Batch Update</option>
                <option value="concession">Fee Concession / Installment Info</option>
              </select>

              <input
                type="text"
                required
                minLength={4}
                placeholder="Notification headline"
                value={alertForm.title}
                onChange={(e) => setAlertForm({ ...alertForm, title: e.target.value })}
                className="input-field"
              />

              <textarea
                rows={3}
                required
                minLength={8}
                placeholder="Clear action steps, dates, and Accounts counter details..."
                value={alertForm.message}
                onChange={(e) => setAlertForm({ ...alertForm, message: e.target.value })}
                className="input-field"
              />

              <div className="flex items-center justify-between gap-2">
                <select
                  value={alertForm.link_path}
                  onChange={(e) => setAlertForm({ ...alertForm, link_path: e.target.value })}
                  className="input-field w-auto text-xs py-2"
                >
                  <option value="/events">Link to Happenings</option>
                  <option value="/assistant">Link to AI Triage</option>
                  <option value="/ask-privately">Link to Ask Privately</option>
                </select>
                <button type="submit" disabled={sendingAlert} className="btn-primary text-xs">
                  <Send className="h-3.5 w-3.5" />
                  {sendingAlert ? 'Sending...' : 'Notify Students'}
                </button>
              </div>
            </form>
          </div>

          {/* Recent Broadcasts Sent */}
          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <BellRing className="h-4 w-4 text-teal-600" />
              Recent Student Broadcasts
            </div>
            {broadcasts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No fee/scholarship alerts sent in this session yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {broadcasts.map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-navy-900">
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                      {b.title}
                    </div>
                    <p className="mt-1 text-slate-600">{b.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Accounts Counter Document Checklists */}
          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
                <ClipboardCheck className="h-4 w-4 text-amber-600" />
                Accounts Counter Checklists
              </div>
              <Link to="/campus-map" className="text-xs font-bold text-teal-600 hover:underline">
                Manage on Map →
              </Link>
            </div>
            {accChecklists.map((c) => (
              <div key={c.id} className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-3 text-xs space-y-1">
                <div className="font-bold text-navy-900">{c.visit_purpose}</div>
                <div className="text-[11px] text-slate-600">
                  {c.office_counter} · {c.required_documents.length} required document(s)
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Create Circular Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-navy-900">
                Publish Fee / Scholarship Circular
              </h3>
              <button onClick={() => setShowCreateModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCircular} className="space-y-3">
              <input
                type="text"
                required
                minLength={4}
                placeholder="Circular Title (e.g. Even Sem Tuition Fee & Scholarship Schedule)"
                value={newDoc.title}
                onChange={(e) => setNewDoc({ ...newDoc, title: e.target.value })}
                className="input-field"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newDoc.category_slug}
                  onChange={(e) => setNewDoc({ ...newDoc, category_slug: e.target.value })}
                  className="input-field"
                >
                  <option value="fees">Accounts &amp; Fees</option>
                  <option value="scholarships">Scholarships &amp; Financial Aid</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Reference Code (e.g. Circular FIN-2026 §4)"
                  value={newDoc.source_code}
                  onChange={(e) => setNewDoc({ ...newDoc, source_code: e.target.value })}
                  className="input-field"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Keywords (comma-separated: fee deadline, late fine, epass, receipt)"
                value={newDoc.keywords}
                onChange={(e) => setNewDoc({ ...newDoc, keywords: e.target.value })}
                className="input-field"
              />
              <textarea
                rows={4}
                required
                minLength={10}
                placeholder="Approved policy summary (dates, counter numbers, documents required)..."
                value={newDoc.summary}
                onChange={(e) => setNewDoc({ ...newDoc, summary: e.target.value })}
                className="input-field"
              />
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newDoc.notify_students}
                  onChange={(e) => setNewDoc({ ...newDoc, notify_students: e.target.checked })}
                />
                Also send notification alert to all students
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Publish Circular
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Circular Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-navy-900">Update Official Circular</h3>
              <button onClick={() => setEditTarget(null)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateCircular} className="space-y-3">
              <input
                type="text"
                required
                value={editTarget.title}
                onChange={(e) => setEditTarget({ ...editTarget, title: e.target.value })}
                className="input-field"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={editTarget.category_slug}
                  onChange={(e) => setEditTarget({ ...editTarget, category_slug: e.target.value })}
                  className="input-field"
                >
                  <option value="fees">Accounts &amp; Fees</option>
                  <option value="scholarships">Scholarships &amp; Financial Aid</option>
                </select>
                <input
                  type="text"
                  required
                  value={editTarget.source_code}
                  onChange={(e) => setEditTarget({ ...editTarget, source_code: e.target.value })}
                  className="input-field"
                />
              </div>
              <input
                type="text"
                required
                value={editTarget.keywords}
                onChange={(e) => setEditTarget({ ...editTarget, keywords: e.target.value })}
                className="input-field"
              />
              <textarea
                rows={4}
                required
                value={editTarget.summary}
                onChange={(e) => setEditTarget({ ...editTarget, summary: e.target.value })}
                className="input-field"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditTarget(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Save Circular Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
