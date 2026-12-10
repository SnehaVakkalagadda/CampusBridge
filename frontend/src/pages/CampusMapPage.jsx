import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  Clock,
  Compass,
  DoorOpen,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const ZONE_COLORS = {
  academic: { fill: '#E0F2FE', stroke: '#0284C7', label: 'Academic' },
  admin: { fill: '#FEF3C7', stroke: '#D97706', label: 'Admin & Accounts' },
  wellbeing: { fill: '#FFE4E6', stroke: '#E11D48', label: 'Care & Medical' },
  hostel: { fill: '#E0E7FF', stroke: '#4F46E5', label: 'Hostel' },
  facility: { fill: '#CCFBF1', stroke: '#0D9488', label: 'Campus Facility' },
};

export default function CampusMapPage() {
  const { user, showToast } = useAuth();
  const canManageChecklists = ['staff', 'counsellor', 'admin'].includes(user?.role);

  const [locations, setLocations] = useState([]);
  const [cabins, setCabins] = useState([]);
  const [checklists, setChecklists] = useState([]);
  const [checkedDocs, setCheckedDocs] = useState({});

  const [selectedLoc, setSelectedLoc] = useState(null);
  const [locSearch, setLocSearch] = useState('');
  const [cabinSearch, setCabinSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [checklistFilter, setChecklistFilter] = useState('ALL');

  const [showAddChecklist, setShowAddChecklist] = useState(false);
  const [editChecklist, setEditChecklist] = useState(null);
  const [newChecklist, setNewChecklist] = useState({
    office_code: 'ACC',
    office_name: 'Accounts, Fees & Scholarship Wing',
    category_slug: 'fees',
    visit_purpose: '',
    required_documents: '',
    office_counter: '',
    estimated_time: '15 mins',
    tips: '',
  });

  const loadAll = async () => {
    try {
      const [locs, cabs, chks] = await Promise.all([
        api.getLocations(),
        api.getCabins(),
        api.getOfficeChecklists(),
      ]);
      setLocations(locs);
      setCabins(cabs);
      setChecklists(chks);
      if (locs.length > 0 && !selectedLoc) setSelectedLoc(locs[0]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filteredLocations = locations.filter((l) =>
    `${l.name} ${l.code} ${l.floor_info} ${l.directions}`
      .toLowerCase()
      .includes(locSearch.toLowerCase())
  );

  const filteredCabins = cabins.filter((c) => {
    const matchesDept = deptFilter === 'ALL' || c.department === deptFilter;
    const matchesQ = `${c.name} ${c.role_title} ${c.department} ${c.cabin_number}`
      .toLowerCase()
      .includes(cabinSearch.toLowerCase());
    return matchesDept && matchesQ;
  });

  const filteredChecklists = checklists.filter(
    (c) => checklistFilter === 'ALL' || c.office_code === checklistFilter
  );

  const selectedLocChecklists = selectedLoc
    ? checklists.filter((c) => c.office_code === selectedLoc.code)
    : [];

  const handleSelectCabin = (cabin) => {
    const building = locations.find((l) => l.code === cabin.building_code);
    if (building) setSelectedLoc(building);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleDocTick = (checklistId, idx) => {
    const key = `${checklistId}-${idx}`;
    setCheckedDocs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCreateChecklist = async (e) => {
    e.preventDefault();
    try {
      const loc = locations.find((l) => l.code === newChecklist.office_code);
      await api.createOfficeChecklist({
        ...newChecklist,
        office_name: loc ? loc.name : newChecklist.office_name,
      });
      setShowAddChecklist(false);
      setNewChecklist({
        office_code: 'ACC',
        office_name: 'Accounts, Fees & Scholarship Wing',
        category_slug: 'fees',
        visit_purpose: '',
        required_documents: '',
        office_counter: '',
        estimated_time: '15 mins',
        tips: '',
      });
      await loadAll();
      showToast('Office visit checklist added!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateChecklist = async (e) => {
    e.preventDefault();
    if (!editChecklist) return;
    try {
      await api.updateOfficeChecklist(editChecklist.id, {
        visit_purpose: editChecklist.visit_purpose,
        required_documents: editChecklist.required_documents_raw,
        office_counter: editChecklist.office_counter,
        estimated_time: editChecklist.estimated_time,
        tips: editChecklist.tips,
      });
      setEditChecklist(null);
      await loadAll();
      showToast('Office checklist updated!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteChecklist = async (id) => {
    try {
      await api.deleteOfficeChecklist(id);
      await loadAll();
      showToast('Checklist removed.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900">
          Interactive Campus Map, Office Checklists &amp; Faculty Cabins
        </h1>
        <p className="text-sm text-slate-600">
          Locate offices, check required documents before visiting in person, and find exact faculty cabin numbers.
        </p>
      </div>

      {/* Map + Selected Directions & Building Checklist */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 glass-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={locSearch}
                onChange={(e) => setLocSearch(e.target.value)}
                placeholder="Find office: Accounts, Library, Counselling, Hostel, Admin..."
                className="input-field pl-9 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {Object.entries(ZONE_COLORS).map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1 font-medium text-slate-600">
                  <span
                    className="h-2.5 w-2.5 rounded-full border"
                    style={{ backgroundColor: v.fill, borderColor: v.stroke }}
                  />
                  {v.label}
                </span>
              ))}
            </div>
          </div>

          {/* Interactive SVG Campus Map */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 overflow-x-auto">
            <svg viewBox="0 0 700 440" className="w-full min-w-[540px] h-auto select-none">
              <rect x="10" y="10" width="680" height="420" rx="20" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
              <path d="M 40 165 L 660 165" stroke="#E2E8F0" strokeWidth="14" strokeLinecap="round" />
              <path d="M 40 295 L 660 295" stroke="#E2E8F0" strokeWidth="14" strokeLinecap="round" />
              <path d="M 270 30 L 270 410" stroke="#E2E8F0" strokeWidth="14" strokeLinecap="round" />
              <path d="M 420 30 L 420 410" stroke="#E2E8F0" strokeWidth="12" strokeLinecap="round" />

              <rect x="20" y="148" width="44" height="34" rx="8" fill="#0F2942" />
              <text x="42" y="169" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="700">
                GATE
              </text>

              {locations.map((loc) => {
                const style = ZONE_COLORS[loc.zone_type] || ZONE_COLORS.facility;
                const isSelected = selectedLoc?.code === loc.code;
                const isMatched =
                  !locSearch.trim() || filteredLocations.some((fl) => fl.code === loc.code);

                return (
                  <g
                    key={loc.code}
                    onClick={() => setSelectedLoc(loc)}
                    className="cursor-pointer transition-opacity"
                    style={{ opacity: isMatched ? 1 : 0.35 }}
                  >
                    <rect
                      x={loc.svg_x}
                      y={loc.svg_y}
                      width={loc.svg_w}
                      height={loc.svg_h}
                      rx="14"
                      fill={style.fill}
                      stroke={isSelected ? '#0F2942' : style.stroke}
                      strokeWidth={isSelected ? 3.5 : 1.75}
                    />
                    <text
                      x={loc.svg_x + loc.svg_w / 2}
                      y={loc.svg_y + 28}
                      textAnchor="middle"
                      fill="#0F2942"
                      fontSize="11"
                      fontWeight="800"
                    >
                      {loc.code}
                    </text>
                    <text
                      x={loc.svg_x + loc.svg_w / 2}
                      y={loc.svg_y + 46}
                      textAnchor="middle"
                      fill="#334155"
                      fontSize="9.5"
                      fontWeight="600"
                    >
                      {loc.name.length > 24 ? `${loc.name.slice(0, 22)}…` : loc.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {filteredLocations.map((loc) => (
              <button
                key={loc.code}
                onClick={() => setSelectedLoc(loc)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition ${
                  selectedLoc?.code === loc.code
                    ? 'border-navy-900 bg-navy-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {loc.code} · {loc.name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Selected Location Card + Required Documents */}
        <div className="lg:col-span-5 space-y-4">
          {selectedLoc && (
            <div className="glass-card p-5 space-y-4 border-teal-200">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                    Building Code: {selectedLoc.code}
                  </span>
                  <h2 className="mt-2 text-lg font-extrabold text-navy-900">{selectedLoc.name}</h2>
                  <p className="text-xs text-slate-600 mt-0.5">{selectedLoc.floor_info}</p>
                </div>
                <MapPin className="h-5 w-5 text-teal-600 shrink-0" />
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-navy-900">
                  <Compass className="h-4 w-4 text-teal-600" />
                  Walking Directions
                </div>
                <p className="text-slate-700 leading-relaxed">{selectedLoc.directions}</p>
              </div>

              <div className="space-y-1.5 text-xs text-slate-700">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-slate-400" />
                  <span>{selectedLoc.opening_hours}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-slate-400" />
                  <span>{selectedLoc.contact_ext}</span>
                </div>
              </div>

              {selectedLocChecklists.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <ClipboardCheck className="h-4 w-4 text-amber-600" />
                    Before You Visit {selectedLoc.code} — Bring These Documents:
                  </div>
                  {selectedLocChecklists.map((chk) => (
                    <div key={chk.id} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs space-y-1.5">
                      <div className="font-bold text-navy-900">{chk.visit_purpose}</div>
                      <div className="text-[11px] text-slate-600">
                        {chk.office_counter} · Est. {chk.estimated_time}
                      </div>
                      <ul className="space-y-1 pt-1">
                        {chk.required_documents.map((doc, idx) => {
                          const key = `${chk.id}-${idx}`;
                          return (
                            <li key={idx}>
                              <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={Boolean(checkedDocs[key])}
                                  onChange={() => toggleDocTick(chk.id, idx)}
                                  className="mt-0.5 rounded text-teal-600"
                                />
                                <span className={checkedDocs[key] ? 'line-through text-slate-400' : ''}>
                                  {doc}
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Complete Office Checklists Directory */}
      <section className="glass-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-amber-600" />
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Office Checklists — Required Documents Before Physical Visits
              </h2>
              <p className="text-xs text-slate-500">
                Tick off documents before heading to an office so you never make repeated trips.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={checklistFilter}
              onChange={(e) => setChecklistFilter(e.target.value)}
              className="input-field py-1.5 text-xs w-auto"
            >
              <option value="ALL">All Offices</option>
              <option value="ACC">Accounts &amp; Scholarships (ACC)</option>
              <option value="ADM">Administration (ADM)</option>
              <option value="AB">Academic Block (AB)</option>
              <option value="HST">Hostel Office (HST)</option>
              <option value="MED">Medical Centre (MED)</option>
            </select>
            {canManageChecklists && (
              <button onClick={() => setShowAddChecklist(true)} className="btn-primary text-xs py-1.5">
                <Plus className="h-3.5 w-3.5" />
                Add Checklist
              </button>
            )}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {filteredChecklists.map((chk) => (
            <div key={chk.id} className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                    {chk.office_code} · {chk.office_counter}
                  </span>
                  <h3 className="mt-1.5 text-sm font-extrabold text-navy-900">{chk.visit_purpose}</h3>
                  <div className="text-[11px] text-slate-500">
                    {chk.office_name} · Est. time: <strong>{chk.estimated_time}</strong>
                  </div>
                </div>
                {canManageChecklists && (
                  <div className="flex gap-1">
                    <button
                      onClick={() => setEditChecklist({ ...chk })}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-navy-900"
                      title="Edit checklist"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteChecklist(chk.id)}
                      className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Delete checklist"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <ul className="space-y-1.5">
                {chk.required_documents.map((doc, idx) => {
                  const key = `dir-${chk.id}-${idx}`;
                  return (
                    <li key={idx}>
                      <label className="flex items-start gap-2 cursor-pointer text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(checkedDocs[key])}
                          onChange={() => toggleDocTick(`dir-${chk.id}`, idx)}
                          className="mt-0.5 rounded text-teal-600"
                        />
                        <span className={checkedDocs[key] ? 'line-through text-slate-400' : ''}>
                          {doc}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>

              {chk.tips && (
                <div className="rounded-xl bg-teal-50/70 border border-teal-100 px-3 py-2 text-[11px] text-teal-900">
                  <strong>Tip:</strong> {chk.tips}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Faculty Cabin Directory */}
      <section className="glass-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Faculty &amp; Official Cabin Directory
            </h2>
            <p className="text-xs text-slate-500">
              Find exact cabin numbers, roles, departments &amp; visiting hours. Click any card to highlight on map.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={cabinSearch}
                onChange={(e) => setCabinSearch(e.target.value)}
                placeholder="Search faculty or cabin..."
                className="input-field pl-8 py-1.5 text-xs w-52"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="input-field py-1.5 text-xs w-auto"
            >
              <option value="ALL">All Departments</option>
              <option value="CSE">CSE</option>
              <option value="ECE">ECE</option>
              <option value="Accounts & Fees">Accounts &amp; Fees</option>
              <option value="Administration">Administration</option>
              <option value="Hostel">Hostel</option>
              <option value="Counselling">Counselling</option>
              <option value="Medical">Medical</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredCabins.map((c) => (
            <button
              key={c.id}
              onClick={() => handleSelectCabin(c)}
              className="text-left rounded-2xl border border-slate-200 p-4 hover:border-teal-400 hover:bg-teal-50/30 transition space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-navy-900">{c.name}</div>
                  <div className="text-xs font-medium text-teal-700">{c.role_title}</div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-2.5 py-1 text-xs font-mono font-bold text-white shrink-0">
                  <DoorOpen className="h-3 w-3" />
                  {c.cabin_number}
                </span>
              </div>
              <div className="text-xs text-slate-600">
                <strong>{c.department}</strong> · {c.floor} (Building {c.building_code})
              </div>
              <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <span>{c.visiting_hours}</span>
                <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                  <Mail className="h-3 w-3" />
                  Locate
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Add Checklist Modal */}
      {showAddChecklist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-navy-900">Add Office Visit Checklist</h3>
              <button onClick={() => setShowAddChecklist(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateChecklist} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newChecklist.office_code}
                  onChange={(e) => setNewChecklist({ ...newChecklist, office_code: e.target.value })}
                  className="input-field"
                >
                  <option value="ACC">Accounts &amp; Fees (ACC)</option>
                  <option value="ADM">Administration (ADM)</option>
                  <option value="AB">Academic Block (AB)</option>
                  <option value="HST">Hostel Office (HST)</option>
                  <option value="MED">Medical Centre (MED)</option>
                  <option value="WELL">Counselling (WELL)</option>
                </select>
                <select
                  value={newChecklist.category_slug}
                  onChange={(e) => setNewChecklist({ ...newChecklist, category_slug: e.target.value })}
                  className="input-field"
                >
                  <option value="fees">Fees</option>
                  <option value="scholarships">Scholarships</option>
                  <option value="administration">Administration</option>
                  <option value="academics">Academics</option>
                  <option value="hostel">Hostel</option>
                  <option value="medical">Medical</option>
                </select>
              </div>
              <input
                type="text"
                required
                placeholder="Visit Purpose (e.g. Education Loan Fee Structure Letter)"
                value={newChecklist.visit_purpose}
                onChange={(e) => setNewChecklist({ ...newChecklist, visit_purpose: e.target.value })}
                className="input-field"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Counter / Room (e.g. Counter 2)"
                  value={newChecklist.office_counter}
                  onChange={(e) => setNewChecklist({ ...newChecklist, office_counter: e.target.value })}
                  className="input-field"
                />
                <input
                  type="text"
                  placeholder="Estimated Time (e.g. 1 working day)"
                  value={newChecklist.estimated_time}
                  onChange={(e) => setNewChecklist({ ...newChecklist, estimated_time: e.target.value })}
                  className="input-field"
                />
              </div>
              <textarea
                rows={4}
                required
                placeholder="Required documents (one per line)..."
                value={newChecklist.required_documents}
                onChange={(e) => setNewChecklist({ ...newChecklist, required_documents: e.target.value })}
                className="input-field"
              />
              <input
                type="text"
                placeholder="Helpful tip for students (optional)"
                value={newChecklist.tips}
                onChange={(e) => setNewChecklist({ ...newChecklist, tips: e.target.value })}
                className="input-field"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddChecklist(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Save Checklist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Checklist Modal */}
      {editChecklist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <div className="glass-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-navy-900">Edit Office Visit Checklist</h3>
              <button onClick={() => setEditChecklist(null)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateChecklist} className="space-y-3">
              <input
                type="text"
                required
                value={editChecklist.visit_purpose}
                onChange={(e) => setEditChecklist({ ...editChecklist, visit_purpose: e.target.value })}
                className="input-field"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editChecklist.office_counter}
                  onChange={(e) => setEditChecklist({ ...editChecklist, office_counter: e.target.value })}
                  className="input-field"
                />
                <input
                  type="text"
                  value={editChecklist.estimated_time}
                  onChange={(e) => setEditChecklist({ ...editChecklist, estimated_time: e.target.value })}
                  className="input-field"
                />
              </div>
              <textarea
                rows={4}
                required
                value={editChecklist.required_documents_raw}
                onChange={(e) => setEditChecklist({ ...editChecklist, required_documents_raw: e.target.value })}
                className="input-field"
              />
              <input
                type="text"
                value={editChecklist.tips}
                onChange={(e) => setEditChecklist({ ...editChecklist, tips: e.target.value })}
                className="input-field"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditChecklist(null)} className="btn-secondary">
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
    </div>
  );
}
