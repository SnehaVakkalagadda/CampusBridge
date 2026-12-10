import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  FilePlus2,
  HandHelping,
  Search,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';

export default function ResourcesPage() {
  const { user, showToast, refreshNotifications } = useAuth();
  const [searchParams] = useSearchParams();

  const isStaffOrAdmin = ['staff', 'admin'].includes(user?.role);
  const staffDept = user?.department_code === 'ECE' ? 'ECE' : 'CSE';

  const [resources, setResources] = useState([]);
  const [requests, setRequests] = useState([]);
  const [q, setQ] = useState('');
  const [department, setDepartment] = useState(isStaffOrAdmin ? staffDept : 'ALL');
  const [year, setYear] = useState('ALL');
  const [resourceType, setResourceType] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const [previewItem, setPreviewItem] = useState(null);
  const [showRequestModal, setShowRequestModal] = useState(searchParams.get('openRequest') === '1');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [fulfillTarget, setFulfillTarget] = useState(null);

  const [reqForm, setReqForm] = useState({
    title: '',
    department: 'CSE',
    year: 1,
    semester: 2,
    subject: '',
    resource_type: 'Lab Manual',
    issue_type: 'missing',
    notes: '',
    urgency: 'High',
  });

  const [uploadForm, setUploadForm] = useState({
    title: '',
    resource_type: 'Notes',
    department: staffDept,
    year: 1,
    semester: 1,
    subject: '',
    subject_code: '',
    description: '',
    content_preview: '',
  });

  const [fulfillForm, setFulfillForm] = useState({
    title: '',
    resource_type: 'Question Bank',
    description: '',
    content_preview: '',
  });

  const loadAll = async () => {
    try {
      const [resList, reqList] = await Promise.all([
        api.getResources({
          q,
          department: isStaffOrAdmin ? (user?.role === 'admin' ? 'ALL' : staffDept) : department,
          year: year === 'ALL' ? null : Number(year),
          resource_type: resourceType,
        }),
        api.getMaterialRequests(),
      ]);
      setResources(resList);
      setRequests(reqList);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [department, year, resourceType, user?.role]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadAll();
  };

  const handlePreviewAndDownload = async (item) => {
    setPreviewItem(item);
    try {
      const updated = await api.recordDownload(item.id);
      setResources((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, downloads_count: updated.downloads_count } : r))
      );
    } catch {
      // ignore
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    try {
      await api.createMaterialRequest({
        ...reqForm,
        year: Number(reqForm.year),
        semester: Number(reqForm.semester),
      });
      setShowRequestModal(false);
      setReqForm({
        title: '',
        department: 'CSE',
        year: 1,
        semester: 2,
        subject: '',
        resource_type: 'Lab Manual',
        issue_type: 'missing',
        notes: '',
        urgency: 'High',
      });
      await loadAll();
      await refreshNotifications();
      showToast('Missing material request routed to Subject Coordinator!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUploadNew = async (e) => {
    e.preventDefault();
    try {
      await api.createResource({
        ...uploadForm,
        year: Number(uploadForm.year),
        semester: Number(uploadForm.semester),
      });
      setShowUploadModal(false);
      setUploadForm({
        title: '',
        resource_type: 'Notes',
        department: staffDept,
        year: 1,
        semester: 1,
        subject: '',
        subject_code: '',
        description: '',
        content_preview: '',
      });
      await loadAll();
      showToast('Document published to Academic Resources!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      await api.updateResource(editTarget.id, {
        title: editTarget.title,
        resource_type: editTarget.resource_type,
        subject: editTarget.subject,
        description: editTarget.description,
        content_preview: editTarget.content_preview,
      });
      setEditTarget(null);
      await loadAll();
      showToast('Document updated cleanly!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteResource = async (id) => {
    try {
      await api.deleteResource(id);
      await loadAll();
      showToast('Document removed.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleNeedToo = async (id) => {
    try {
      const updated = await api.toggleNeedToo(id);
      setRequests((prev) => prev.map((r) => (r.id === id ? updated : r)));
      showToast(
        updated.user_has_demanded
          ? "Added your 'I need this too' vote — you'll be notified when uploaded!"
          : 'Removed your demand vote.'
      );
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
      await loadAll();
      await refreshNotifications();
      showToast('Material uploaded & all requesting students notified!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Faculty / Staff Focused Workspace (Requested Materials + Own Department Documents to Upload/Edit)
  if (isStaffOrAdmin) {
    const openReqs = requests.filter((r) => r.status !== 'fulfilled');
    const deptLabel = user?.role === 'admin' ? 'All Departments' : `${staffDept} Department`;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-navy-900">
              Manage Study Materials · {deptLabel}
            </h1>
            <p className="text-sm text-slate-600">
              Fulfill missing/outdated student requests, upload new official documents, or replace existing files.
            </p>
          </div>
          <button onClick={() => setShowUploadModal(true)} className="btn-primary shrink-0">
            <Upload className="h-4 w-4" />
            Upload New Document
          </button>
        </div>

        {/* 1. Student Requests Waiting for Upload/Correction */}
        <section className="glass-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <HandHelping className="h-5 w-5 text-amber-600" />
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Requested &amp; Outdated Materials ({openReqs.length} open)
              </h2>
              <p className="text-xs text-slate-500">
                Upload once to fulfill class demand and notify every waiting student automatically.
              </p>
            </div>
          </div>

          {openReqs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-emerald-700 font-semibold">
              All student material requests are currently fulfilled!
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {openReqs.map((mr) => (
                <div key={mr.id} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={mr.status} />
                    <PriorityBadge priority={mr.urgency} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-navy-900">{mr.title}</h3>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {mr.department} · Year {mr.year} · {mr.subject} · Issue:{' '}
                      <strong className="capitalize">{mr.issue_type}</strong>
                    </div>
                    {mr.notes && <p className="text-xs text-slate-700 mt-1.5">{mr.notes}</p>}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-amber-200/60">
                    <span className="text-xs font-bold text-navy-900">
                      {mr.demand_count} student(s) waiting
                    </span>
                    <button
                      onClick={() => {
                        setFulfillTarget(mr);
                        setFulfillForm({
                          title: mr.title,
                          resource_type: mr.resource_type,
                          description: `Uploaded by ${user.full_name} in response to student request.`,
                          content_preview: `Complete verified ${mr.resource_type} for ${mr.subject} (${mr.department} Year ${mr.year}).`,
                        });
                      }}
                      className="btn-navy text-xs py-1.5"
                    >
                      Upload &amp; Notify Students
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 2. Department Documents (View & Update Only Your Dept's Docs) */}
        <section className="glass-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Published Documents ({deptLabel})
              </h2>
              <p className="text-xs text-slate-500">
                Update outdated files or verify what is currently live for your students.
              </p>
            </div>
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Filter by subject or title..."
                className="input-field py-1.5 text-xs w-56"
              />
              <button type="submit" className="btn-secondary text-xs py-1.5">
                Filter
              </button>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-bold">Title &amp; Subject</th>
                  <th className="py-2.5 pr-4 font-bold">Type</th>
                  <th className="py-2.5 pr-4 font-bold">Year / Sem</th>
                  <th className="py-2.5 pr-4 font-bold">Views</th>
                  <th className="py-2.5 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resources.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="py-3 pr-4">
                      <div className="font-bold text-navy-900">{r.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {r.department} · {r.subject}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                        {r.resource_type}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      Yr {r.year} · Sem {r.semester}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{r.downloads_count}</td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => setEditTarget({ ...r })}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3 w-3" />
                        Update
                      </button>
                      <button
                        onClick={() => handleDeleteResource(r.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Upload New Document Modal */}
        {showUploadModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
            <div className="glass-card max-w-lg w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-navy-900">Upload Official Document</h3>
                <button onClick={() => setShowUploadModal(false)} className="p-1 rounded-lg hover:bg-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleUploadNew} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Document Title (e.g. DBMS Unit 4 Lecture Notes)"
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                  className="input-field"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Subject Name"
                    value={uploadForm.subject}
                    onChange={(e) => setUploadForm({ ...uploadForm, subject: e.target.value })}
                    className="input-field"
                  />
                  <select
                    value={uploadForm.resource_type}
                    onChange={(e) => setUploadForm({ ...uploadForm, resource_type: e.target.value })}
                    className="input-field"
                  >
                    <option value="Notes">Notes</option>
                    <option value="Lab Manual">Lab Manual</option>
                    <option value="Question Bank">Question Bank</option>
                    <option value="Syllabus">Syllabus</option>
                    <option value="PDF">PDF</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <select
                    value={uploadForm.department}
                    onChange={(e) => setUploadForm({ ...uploadForm, department: e.target.value })}
                    className="input-field"
                  >
                    <option value="CSE">CSE</option>
                    <option value="ECE">ECE</option>
                  </select>
                  <select
                    value={uploadForm.year}
                    onChange={(e) => setUploadForm({ ...uploadForm, year: e.target.value })}
                    className="input-field"
                  >
                    <option value={1}>Year 1</option>
                    <option value={2}>Year 2</option>
                    <option value={3}>Year 3</option>
                    <option value={4}>Year 4</option>
                  </select>
                  <select
                    value={uploadForm.semester}
                    onChange={(e) => setUploadForm({ ...uploadForm, semester: e.target.value })}
                    className="input-field"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>Sem {s}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Short description"
                  value={uploadForm.description}
                  onChange={(e) => setUploadForm({ ...uploadForm, description: e.target.value })}
                  className="input-field"
                />
                <textarea
                  rows={3}
                  required
                  placeholder="Document summary / unit outline / link details"
                  value={uploadForm.content_preview}
                  onChange={(e) => setUploadForm({ ...uploadForm, content_preview: e.target.value })}
                  className="input-field"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowUploadModal(false)} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Publish Document
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit / Replace Document Modal */}
        {editTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
            <div className="glass-card max-w-lg w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-navy-900">Update / Replace Document</h3>
                <button onClick={() => setEditTarget(null)} className="p-1 rounded-lg hover:bg-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleEditSave} className="space-y-3">
                <input
                  type="text"
                  required
                  value={editTarget.title}
                  onChange={(e) => setEditTarget({ ...editTarget, title: e.target.value })}
                  className="input-field"
                />
                <input
                  type="text"
                  required
                  value={editTarget.subject}
                  onChange={(e) => setEditTarget({ ...editTarget, subject: e.target.value })}
                  className="input-field"
                />
                <input
                  type="text"
                  required
                  value={editTarget.description}
                  onChange={(e) => setEditTarget({ ...editTarget, description: e.target.value })}
                  className="input-field"
                />
                <textarea
                  rows={4}
                  required
                  value={editTarget.content_preview}
                  onChange={(e) => setEditTarget({ ...editTarget, content_preview: e.target.value })}
                  className="input-field"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditTarget(null)} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Fulfill Material Request Modal */}
        {fulfillTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
            <div className="glass-card max-w-lg w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-navy-900">
                  Fulfill Request &amp; Notify {fulfillTarget.demand_count} Student(s)
                </h3>
                <button onClick={() => setFulfillTarget(null)} className="p-1 hover:bg-slate-100 rounded-lg">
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
                    Publish Resource &amp; Notify Class
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Student & Mentor View (Search, Filter, Preview, Request Missing Material, "I need this too")
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">Academic Resources &amp; Study Hub</h1>
          <p className="text-sm text-slate-600">
            Find verified notes, syllabi, question banks &amp; lab manuals — or request missing materials with class demand.
          </p>
        </div>
        <button onClick={() => setShowRequestModal(true)} className="btn-primary shrink-0">
          <FilePlus2 className="h-4 w-4" />
          Request Missing / Outdated Material
        </button>
      </div>

      {/* Filters */}
      <form onSubmit={handleSearchSubmit} className="glass-card p-4 grid sm:grid-cols-12 gap-3">
        <div className="sm:col-span-5 relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search subject, code, notes, lab manual..."
            className="input-field pl-9"
          />
        </div>
        <div className="sm:col-span-2">
          <select value={department} onChange={(e) => setDepartment(e.target.value)} className="input-field">
            <option value="ALL">All Depts</option>
            <option value="CSE">CSE</option>
            <option value="ECE">ECE</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <select value={year} onChange={(e) => setYear(e.target.value)} className="input-field">
            <option value="ALL">All Years</option>
            <option value="1">1st Year</option>
            <option value="2">2nd Year</option>
            <option value="3">3rd Year</option>
            <option value="4">4th Year</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <select value={resourceType} onChange={(e) => setResourceType(e.target.value)} className="input-field">
            <option value="ALL">All Types</option>
            <option value="Notes">Notes</option>
            <option value="Lab Manual">Lab Manual</option>
            <option value="Question Bank">Question Bank</option>
            <option value="Syllabus">Syllabus</option>
            <option value="PDF">PDF</option>
          </select>
        </div>
        <div className="sm:col-span-1">
          <button type="submit" className="btn-navy w-full h-full">
            Go
          </button>
        </div>
      </form>

      {/* Resources Grid */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          [1, 2, 3].map((i) => <div key={i} className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />)
        ) : resources.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3 glass-card p-8 text-center space-y-3">
            <BookOpen className="h-8 w-8 text-teal-600 mx-auto" />
            <div className="text-sm font-bold text-navy-900">No resources matched those filters</div>
            <p className="text-xs text-slate-500">
              Can't find what you need? Report it as missing so the Subject Coordinator uploads it for everyone.
            </p>
            <button onClick={() => setShowRequestModal(true)} className="btn-primary">
              Request Missing Material
            </button>
          </div>
        ) : (
          resources.map((r) => (
            <div key={r.id} className="glass-card p-5 flex flex-col justify-between gap-4 hover:border-teal-300 transition">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                    {r.resource_type}
                  </span>
                  {r.is_verified_official ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Official Verified
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-indigo-700">Peer Shared</span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-navy-900 leading-snug">{r.title}</h3>
                <div className="text-xs font-medium text-teal-700">
                  {r.department} · Year {r.year} · Sem {r.semester} · {r.subject}
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">{r.description}</p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-[11px] text-slate-500">{r.downloads_count} views/downloads</span>
                <button
                  onClick={() => handlePreviewAndDownload(r)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  Preview / Open
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Missing Material Requests & Shared Demand */}
      <section className="glass-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <HandHelping className="h-5 w-5 text-amber-600" />
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Missing &amp; Outdated Material Requests (Shared Class Demand)
            </h2>
            <p className="text-xs text-slate-500">
              Click <strong>“I need this too”</strong> to boost priority and get notified automatically when uploaded.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {requests.map((mr) => (
            <div key={mr.id} className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={mr.status} />
                <PriorityBadge priority={mr.urgency} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-navy-900">{mr.title}</h3>
                <div className="text-xs text-slate-500 mt-0.5">
                  {mr.department} · Year {mr.year} · {mr.subject} ({mr.issue_type}) · Routed to{' '}
                  <strong>{mr.coordinator_name}</strong>
                </div>
                {mr.notes && <p className="text-xs text-slate-600 mt-1.5">{mr.notes}</p>}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                {mr.status !== 'fulfilled' ? (
                  <button
                    onClick={() => handleNeedToo(mr.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                      mr.user_has_demanded
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'
                    }`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    I need this too ({mr.demand_count})
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Fulfilled &amp; Added Above ({mr.demand_count} students notified)
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Resource Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-xl w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-teal-700">{previewItem.resource_type}</span>
                <h3 className="text-lg font-extrabold text-navy-900">{previewItem.title}</h3>
                <div className="text-xs text-slate-500">
                  {previewItem.department} · Year {previewItem.year} · Sem {previewItem.semester} · Uploaded by {previewItem.uploaded_by}
                </div>
              </div>
              <button onClick={() => setPreviewItem(null)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
              {previewItem.content_preview || previewItem.description}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setPreviewItem(null)} className="btn-secondary text-xs">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Missing Material Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-navy-900">Report Missing / Outdated Material</h3>
              <button onClick={() => setShowRequestModal(false)} className="p-1 hover:bg-slate-100 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateRequest} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Material title (e.g. Operating Systems Unit 4 Notes)"
                value={reqForm.title}
                onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })}
                className="input-field"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Subject (e.g. Operating Systems)"
                  value={reqForm.subject}
                  onChange={(e) => setReqForm({ ...reqForm, subject: e.target.value })}
                  className="input-field"
                />
                <select
                  value={reqForm.department}
                  onChange={(e) => setReqForm({ ...reqForm, department: e.target.value })}
                  className="input-field"
                >
                  <option value="CSE">CSE</option>
                  <option value="ECE">ECE</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={reqForm.year}
                  onChange={(e) => setReqForm({ ...reqForm, year: e.target.value })}
                  className="input-field"
                >
                  <option value={1}>Year 1</option>
                  <option value={2}>Year 2</option>
                  <option value={3}>Year 3</option>
                  <option value={4}>Year 4</option>
                </select>
                <select
                  value={reqForm.resource_type}
                  onChange={(e) => setReqForm({ ...reqForm, resource_type: e.target.value })}
                  className="input-field"
                >
                  <option value="Lab Manual">Lab Manual</option>
                  <option value="Notes">Notes</option>
                  <option value="Question Bank">Question Bank</option>
                  <option value="Syllabus">Syllabus</option>
                </select>
                <select
                  value={reqForm.urgency}
                  onChange={(e) => setReqForm({ ...reqForm, urgency: e.target.value })}
                  className="input-field"
                >
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent (Exam Soon)</option>
                </select>
              </div>
              <textarea
                rows={3}
                placeholder="Why is it needed? (e.g. Practical exam in 4 days)"
                value={reqForm.notes}
                onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
                className="input-field"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowRequestModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Route to Subject Coordinator
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
