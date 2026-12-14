import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  HeartHandshake,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_CARDS = [
  {
    key: 'arjun',
    name: 'Arjun Reddy',
    role: 'Student · 3rd Yr CSE (Arjun Scenario)',
    desc: '68% attendance before exam form deadline — transferred HOD to Exam Cell without re-explaining.',
    badge: 'Arjun Journey',
    color: 'border-sky-300 bg-sky-50/70 hover:border-sky-500',
  },
  {
    key: 'priya',
    name: 'Priya Nair',
    role: 'Student · 2nd Yr CSE (Track 01 Demo)',
    desc: 'Flagship multi-need journey: scholarship delayed, hostel fee due & trouble sleeping.',
    badge: 'Track 01 Persona',
    color: 'border-emerald-300 bg-emerald-50/70 hover:border-emerald-500',
  },
  {
    key: 'student',
    name: 'Ananya Reddy',
    role: 'Student · 1st Yr CSE',
    desc: 'Ask privately, use guided support, request notes & book wellbeing slots.',
    badge: 'Student Journey',
    color: 'border-teal-200 bg-teal-50/60 hover:border-teal-400',
  },
  {
    key: 'mentor',
    name: 'Vikram Aditya',
    role: 'Senior / Mentor · 4th Yr CSE',
    desc: 'Answer fresher doubts, respond to tags & promote answers to FAQ.',
    badge: 'Peer Mentor',
    color: 'border-indigo-200 bg-indigo-50/50 hover:border-indigo-400',
  },
  {
    key: 'navigator',
    name: 'Asha Menon',
    role: 'Student Support Navigator',
    desc: 'Claim navigator requests, talk directly with students & route cleanly to any office.',
    badge: 'Navigator Desk',
    color: 'border-teal-200 bg-teal-50/50 hover:border-teal-500',
  },
  {
    key: 'staff',
    name: 'Prof. Rajesh Sharma',
    role: 'Faculty / Subject Coordinator',
    desc: 'Review academic handoffs & upload requested study materials.',
    badge: 'Academic Staff',
    color: 'border-sky-200 bg-sky-50/50 hover:border-sky-400',
  },
  {
    key: 'accounts',
    name: 'Suresh Menon',
    role: 'Accounts & Fees Officer',
    desc: 'Handle private fee reimbursement & scholarship handoffs safely.',
    badge: 'Accounts Dept',
    color: 'border-amber-200 bg-amber-50/50 hover:border-amber-400',
  },
  {
    key: 'icc',
    name: 'Prof. Nandini Rao',
    role: 'Anti-Ragging / ICC Officer',
    desc: 'Handle confidential ragging, harassment, and campus safety conduct reports.',
    badge: 'Safety & Conduct',
    color: 'border-purple-200 bg-purple-50/50 hover:border-purple-400',
  },
  {
    key: 'counsellor',
    name: 'Dr. Meera Krishnan',
    role: 'Lead Counsellor',
    desc: 'Manage confidential counselling slots, care plans & read-only Triage Test Bench.',
    badge: 'Lead Counsellor',
    color: 'border-rose-200 bg-rose-50/50 hover:border-rose-400',
  },
  {
    key: 'counsellor_peer',
    name: 'Dr. Arjun Verma',
    role: 'Campus Counsellor',
    desc: 'Confidential mental health handoffs and counselling sessions.',
    badge: 'Counsellor',
    color: 'border-pink-200 bg-pink-50/50 hover:border-pink-400',
  },
  {
    key: 'admin',
    name: 'Dr. Arvind Kapoor',
    role: 'Dean & Administrator',
    desc: 'Run the live Triage Test Bench, view Analytics & moderate experiences.',
    badge: 'Admin Full Access',
    color: 'border-slate-300 bg-slate-100/70 hover:border-navy-700',
  },
];

export default function LoginPage() {
  const { login, switchDemoRole, register, showToast } = useAuth();
  const [mode, setMode] = useState('login'); // login | register
  const [email, setEmail] = useState('ananya.cse@campusbridge.edu');
  const [password, setPassword] = useState('password123');
  const [fullName, setFullName] = useState('');
  const [branch, setBranch] = useState('CSE');
  const [year, setYear] = useState(1);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({
          email,
          password,
          full_name: fullName,
          branch,
          year: Number(year),
          semester: Number(year) * 2 - 1,
          hostel_resident: false,
        });
        showToast('Welcome to CampusBridge! Your student account is ready.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (roleKey) => {
    setError('');
    setSubmitting(true);
    try {
      await switchDemoRole(roleKey);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50/40 to-sky-50 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto w-full grid lg:grid-cols-12 gap-8 items-start">
        {/* Left Pitch & Demo Roles */}
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-navy-900 px-3.5 py-1.5 text-xs font-semibold text-teal-200 shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-teal-400" />
            Track 1 · Student Triage & Smart Routing Prototype
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-navy-900">
              CampusBridge
            </h1>
            <p className="text-lg font-medium text-teal-700">
              A Zero-Judgment Student Query &amp; Smart Routing Portal
            </p>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              No student should have to guess where to go for help. Ask in everyday words, stay
              anonymous when sensitive, get verified college answers fast, or reach the exact
              senior, faculty member, department, or counsellor without being sent from office to office.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="glass-card p-3.5">
              <Lock className="h-5 w-5 text-teal-600 mb-1.5" />
              <div className="text-xs font-bold text-navy-900">Ask Privately</div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Hide identity from staff while verifying campus membership.
              </p>
            </div>
            <div className="glass-card p-3.5">
              <BookOpen className="h-5 w-5 text-sky-600 mb-1.5" />
              <div className="text-xs font-bold text-navy-900">Grounded Answers</div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Cites official circulars &amp; routes unresolved needs cleanly.
              </p>
            </div>
            <div className="glass-card p-3.5">
              <HeartHandshake className="h-5 w-5 text-rose-600 mb-1.5" />
              <div className="text-xs font-bold text-navy-900">Protected Care</div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Counselling &amp; medical requests stay strictly confidential.
              </p>
            </div>
          </div>

          {/* 1-Click Hackathon Demo Roles */}
          <div className="glass-card p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-teal-600" />
                <h2 className="text-sm font-bold text-navy-900">
                  1-Click Hackathon Demo Personas
                </h2>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                Sample accounts · Password: <code className="font-mono">password123</code>
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {DEMO_CARDS.map((card) => (
                <button
                  key={card.key}
                  disabled={submitting}
                  onClick={() => handleDemo(card.key)}
                  className={`text-left rounded-xl border p-3 transition ${card.color}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-navy-900">{card.name}</span>
                    <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200/80">
                      {card.badge}
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-teal-800 mt-0.5">{card.role}</div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-snug">{card.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Login / Register Form */}
        <div className="lg:col-span-5">
          <div className="glass-card p-6 sm:p-8">
            <div className="flex rounded-xl bg-slate-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'login' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Official Campus Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'register' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                New Student Sign Up
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Karthikeya Sharma"
                    className="input-field"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  College Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@campusbridge.edu"
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field"
                />
              </div>

              {mode === 'register' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Branch
                    </label>
                    <select
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      className="input-field"
                    >
                      <option value="CSE">CSE</option>
                      <option value="ECE">ECE</option>
                      <option value="EEE">EEE</option>
                      <option value="MECH">MECH</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Year
                    </label>
                    <select
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      className="input-field"
                    >
                      <option value={1}>1st Year</option>
                      <option value={2}>2nd Year</option>
                      <option value={3}>3rd Year</option>
                      <option value={4}>4th Year</option>
                    </select>
                  </div>
                </div>
              )}

              <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
                {submitting ? 'Signing in...' : mode === 'login' ? 'Sign In to CampusBridge' : 'Create Student Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-6 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-navy-900">
                <ShieldCheck className="h-4 w-4 text-teal-600" />
                Why Campus Login?
              </div>
              <p className="leading-relaxed">
                Signing in verifies you belong to the institution to keep spam out — while letting
                you toggle <strong>Hide My Identity</strong> anytime you ask privately.
              </p>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-slate-500">
              <Users className="h-3.5 w-3.5" />
              <span>Demo Prototype · All data stored locally in SQLite</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
