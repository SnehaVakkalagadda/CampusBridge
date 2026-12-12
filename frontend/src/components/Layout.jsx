import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  CalendarDays,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  FileText,
  HeartHandshake,
  Home,
  Inbox,
  LogOut,
  MapPin,
  Menu,
  MessageSquareHeart,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ErrorBoundary from './ErrorBoundary';
import QuickExitButton from './QuickExitButton';

const PERSONAS = [
  { key: 'priya', label: 'Priya Nair · 2nd Yr CSE (Track 01 Demo)' },
  { key: 'student', label: 'Ananya · Student (1st Yr CSE)' },
  { key: 'mentor', label: 'Vikram · Senior Mentor' },
  { key: 'navigator', label: 'Asha Menon · Support Navigator' },
  { key: 'staff', label: 'Prof. Sharma · Subject Coordinator' },
  { key: 'accounts', label: 'Suresh Menon · Accounts Officer' },
  { key: 'icc', label: 'Prof. Nandini · Anti-Ragging / ICC' },
  { key: 'counsellor', label: 'Dr. Meera · Counsellor' },
  { key: 'medical', label: 'Dr. Kiran · Medical Officer' },
  { key: 'admin', label: 'Dr. Kapoor · Dean Admin' },
];

export default function Layout({ children }) {
  const { user, notifications, unreadCount, toast, switchDemoRole, logout, refreshNotifications } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const role = user?.role || 'student';

  let navSections = [];

  if (role === 'student' || role === 'mentor') {
    navSections = [
      {
        title: 'Support & Care',
        items: [
          { to: '/get-support', label: 'Get Support', icon: HeartHandshake, badge: 'Guided' },
          { to: '/', label: 'Home Dashboard', icon: Home },
          { to: '/ask-privately', label: 'My Requests & Track', icon: ShieldCheck },
          { to: '/assistant', label: 'Quick Chat Triage', icon: Bot },
          { to: '/wellbeing', label: 'Wellbeing & Care', icon: Sparkles },
        ],
      },
      {
        title: 'More',
        collapsible: true,
        items: [
          { to: '/resources', label: 'Academic Resources', icon: BookOpen },
          {
            to: '/community',
            label: role === 'mentor' ? 'Ask Seniors (Mentor)' : 'Ask Seniors & Mentors',
            icon: Users,
            badge: role === 'mentor' ? 'Tagged' : undefined,
          },
          { to: '/campus-map', label: 'Campus Map & Cabins', icon: MapPin },
          { to: '/events', label: 'Recent Happenings', icon: CalendarDays },
          { to: '/experiences', label: 'Student Voices', icon: MessageSquareHeart },
        ],
      },
    ];
  } else if (role === 'staff') {
    const isAccounts = user?.department_code === 'ACCOUNTS';
    const isHostel = user?.department_code === 'HOSTEL';
    const isIcc = user?.department_code === 'ANTI_RAGGING';
    const isNavigator = user?.department_code === 'STUDENT_SUPPORT';

    if (isNavigator) {
      navSections = [
        {
          title: 'Support Navigator Desk',
          items: [
            { to: '/', label: 'Navigator Dashboard', icon: Home },
            { to: '/staff-dashboard', label: 'Navigator Handoff Inbox', icon: Inbox },
            { to: '/triage-lab', label: 'Triage Test Bench', icon: Activity },
          ],
        },
        {
          title: 'Campus Reference',
          items: [{ to: '/campus-map', label: 'Campus Map & Cabins', icon: MapPin }],
        },
      ];
    } else if (isAccounts) {
      navSections = [
        {
          title: 'Accounts & Fees',
          items: [
            { to: '/', label: 'Accounts Dashboard', icon: Home },
            { to: '/staff-dashboard', label: 'Handoff Inbox', icon: Inbox },
            { to: '/accounts-desk', label: 'Circulars & Alerts', icon: FileText },
            { to: '/triage-lab', label: 'Triage Test Bench', icon: Activity },
          ],
        },
        {
          title: 'Campus Reference',
          items: [{ to: '/campus-map', label: 'Campus Map & Cabins', icon: MapPin }],
        },
      ];
    } else if (isIcc) {
      navSections = [
        {
          title: 'Safety & Conduct',
          items: [
            { to: '/', label: 'ICC Dashboard', icon: Home },
            { to: '/staff-dashboard', label: 'Confidential Handoff Inbox', icon: Inbox },
            { to: '/triage-lab', label: 'Triage Test Bench', icon: Activity },
          ],
        },
        {
          title: 'Campus Reference',
          items: [{ to: '/campus-map', label: 'Campus Map & Cabins', icon: MapPin }],
        },
      ];
    } else {
      navSections = [
        {
          title: 'Department Operations',
          items: [
            { to: '/', label: 'Faculty Dashboard', icon: Home },
            { to: '/staff-dashboard', label: 'Handoff Inbox', icon: Inbox },
            ...(!isHostel ? [{ to: '/resources', label: 'Manage Materials', icon: BookOpen }] : []),
            { to: '/events', label: 'Manage Happenings', icon: CalendarDays },
            { to: '/triage-lab', label: 'Triage Test Bench', icon: Activity },
          ],
        },
        {
          title: 'Campus Reference',
          items: [{ to: '/campus-map', label: 'Campus Map & Cabins', icon: MapPin }],
        },
      ];
    }
  } else if (role === 'counsellor' || role === 'medical') {
    navSections = [
      {
        title: role === 'medical' ? 'Medical Care' : 'Confidential Care',
        items: [
          { to: '/', label: role === 'medical' ? 'Medical Dashboard' : 'Counsellor Dashboard', icon: Home },
          { to: '/staff-dashboard', label: 'Confidential Handoff Inbox', icon: Inbox },
          { to: '/wellbeing', label: 'Slots & Case Tracker', icon: HeartHandshake },
          { to: '/triage-lab', label: 'Triage Test Bench', icon: Activity },
        ],
      },
      {
        title: 'Insights & Campus',
        items: [
          ...(role === 'counsellor'
            ? [{ to: '/admin-analytics', label: 'Mental Health Insights', icon: BarChart3 }]
            : []),
          { to: '/campus-map', label: 'Campus Map & Cabins', icon: MapPin },
        ],
      },
    ];
  } else {
    // admin
    navSections = [
      {
        title: 'Administration',
        items: [
          { to: '/admin-analytics', label: 'Insights & Moderation', icon: BarChart3 },
          { to: '/staff-dashboard', label: 'Handoff Inbox', icon: Inbox },
          { to: '/triage-lab', label: 'Triage Test Bench', icon: Activity, badge: 'Demo' },
          { to: '/resources', label: 'Manage Materials', icon: BookOpen },
          { to: '/accounts-desk', label: 'Fee Circulars & Alerts', icon: FileText },
          { to: '/events', label: 'Manage Happenings', icon: CalendarDays },
        ],
      },
      {
        title: 'Campus Directory',
        items: [
          { to: '/', label: 'Overview', icon: Home },
          { to: '/campus-map', label: 'Campus Map & Cabins', icon: MapPin },
        ],
      },
    ];
  }

  const handlePersonaChange = async (e) => {
    const key = e.target.value;
    if (!key) return;
    setSwitching(true);
    try {
      const switched = await switchDemoRole(key);
      if (['staff', 'counsellor', 'medical'].includes(switched.role)) {
        navigate('/staff-dashboard');
      } else if (switched.role === 'admin') {
        navigate('/admin-analytics');
      } else {
        navigate('/');
      }
    } finally {
      setSwitching(false);
    }
  };

  const handleNotifClick = async (n) => {
    try {
      if (!n.is_read) {
        await api.markNotificationRead(n.id);
        await refreshNotifications();
      }
    } catch {
      // ignore
    }
    setNotifOpen(false);
    navigate(n.link_path || '/');
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    await refreshNotifications();
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setSidebarOpen(false)}>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-white">CampusBridge</div>
            <div className="text-[11px] font-medium text-teal-200">Zero-Judgment Support</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1 text-slate-300 hover:bg-white/10 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {navSections.map((section) => {
          const isCollapsible = Boolean(section.collapsible);
          const hasActiveChild = section.items.some((i) => i.to === location.pathname);
          const isOpen = !isCollapsible || moreMenuOpen || hasActiveChild;
          return (
            <div key={section.title}>
              {isCollapsible ? (
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((prev) => !prev)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-lg"
                >
                  <span>{section.title}</span>
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              ) : (
                <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {section.title}
                </div>
              )}
              {isOpen && (
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = location.pathname === item.to;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setSidebarOpen(false)}
                        className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                          active
                            ? 'bg-teal-600 text-white shadow-sm'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{item.label}</span>
                        </span>
                        {item.badge && (
                          <span className="rounded-full bg-teal-400/20 px-2 py-0.5 text-[10px] font-semibold text-teal-200">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="rounded-xl bg-white/5 p-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              style={{ backgroundColor: user?.avatar_color || '#0D9488' }}
            >
              {user?.full_name?.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-white">{user?.full_name}</div>
              <div className="truncate text-xs text-teal-200">{user?.role_display}</div>
            </div>
          </div>
          <div className="mt-2 truncate text-[11px] text-slate-400">{user?.designation}</div>
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-72 max-w-full">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="hidden sm:flex items-center gap-2 rounded-full bg-teal-50 border border-teal-200/70 px-3 py-1 text-xs font-medium text-teal-800">
                <ShieldAlert className="h-3.5 w-3.5 text-teal-600" />
                <span>Hackathon Prototype · Sample College Data & Local Triage Demo</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {(role === 'student' || role === 'mentor') && <QuickExitButton />}
              {/* Demo Persona Switcher */}
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <UserCheck className="h-3.5 w-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                <select
                  aria-label="Quick Demo Role Switcher"
                  disabled={switching}
                  value=""
                  onChange={handlePersonaChange}
                  className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer"
                >
                  <option value="">Switch Demo Role ({user?.role_display})</option>
                  {PERSONAS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Notifications */}
              <div className="relative">
                <button
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
                  aria-label="Notifications"
                >
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-card z-50 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <span className="text-sm font-bold text-navy-900">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-700"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          You are all caught up!
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => handleNotifClick(n)}
                            className={`w-full text-left px-4 py-3 transition hover:bg-slate-50 ${
                              !n.is_read ? 'bg-teal-50/40' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-navy-900">{n.title}</span>
                              {!n.is_read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-teal-600" />}
                            </div>
                            <p className="mt-1 text-xs text-slate-600 line-clamp-2">{n.message}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          <ErrorBoundary>{children}</ErrorBoundary>
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl bg-navy-900 px-4 py-3 text-sm font-medium text-white shadow-card border border-white/10">
          {toast.message}
        </div>
      )}
    </div>
  );
}
