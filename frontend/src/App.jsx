import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import Layout from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import AccountsCircularsPage from './pages/AccountsCircularsPage';
import AdminAnalyticsPage from './pages/AdminAnalyticsPage';
import AskPrivatelyPage from './pages/AskPrivatelyPage';
import AssistantPage from './pages/AssistantPage';
import CampusMapPage from './pages/CampusMapPage';
import CommunityPage from './pages/CommunityPage';
import DashboardPage from './pages/DashboardPage';
import EventsPage from './pages/EventsPage';
import ExperiencesPage from './pages/ExperiencesPage';
import GetSupportPage from './pages/GetSupportPage';
import LoginPage from './pages/LoginPage';
import NeutralExitPage from './pages/NeutralExitPage';
import ResourcesPage from './pages/ResourcesPage';
import StaffDashboardPage from './pages/StaffDashboardPage';
import SupportNavigatorPage from './pages/SupportNavigatorPage';
import TriageLabPage from './pages/TriageLabPage';
import WellbeingPage from './pages/WellbeingPage';

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <div className="h-10 w-10 rounded-2xl bg-teal-600 mx-auto animate-pulse" />
          <div className="text-sm font-semibold text-navy-900">Loading CampusBridge...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const isStudentOrMentor = user.role === 'student' || user.role === 'mentor';
  const isStaffOps = ['staff', 'counsellor', 'admin'].includes(user.role);
  const isAccountsOrAdmin =
    user.role === 'admin' || (user.role === 'staff' && user.department_code === 'ACCOUNTS');
  const canManageMaterials =
    user.role === 'admin' ||
    (user.role === 'staff' &&
      !['ACCOUNTS', 'HOSTEL', 'ANTI_RAGGING', 'STUDENT_SUPPORT'].includes(user.department_code));
  const canManageEvents =
    user.role === 'admin' ||
    (user.role === 'staff' &&
      !['ACCOUNTS', 'ANTI_RAGGING', 'STUDENT_SUPPORT'].includes(user.department_code));
  const canViewResources = isStudentOrMentor || canManageMaterials;
  const canViewEvents = isStudentOrMentor || canManageEvents;
  const canViewInsights = user.role === 'admin';
  const canViewTriageBench =
    user.role === 'admin' || (user.role === 'counsellor' && Boolean(user.is_lead_counsellor));

  return (
    <Routes>
      <Route path="/neutral-exit" element={<NeutralExitPage />} />
      <Route
        path="*"
        element={
          <Layout>
            <ErrorBoundary>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/get-support" element={isStudentOrMentor ? <GetSupportPage /> : <Navigate to="/" replace />} />
                <Route path="/support-navigator" element={isStudentOrMentor ? <SupportNavigatorPage /> : <Navigate to="/" replace />} />
                <Route path="/assistant" element={isStudentOrMentor ? <AssistantPage /> : <Navigate to="/" replace />} />
                <Route path="/ask-privately" element={isStudentOrMentor ? <AskPrivatelyPage /> : <Navigate to="/" replace />} />
                <Route path="/resources" element={canViewResources ? <ResourcesPage /> : <Navigate to="/" replace />} />
                <Route path="/accounts-desk" element={isAccountsOrAdmin ? <AccountsCircularsPage /> : <Navigate to="/" replace />} />
                <Route path="/community" element={isStudentOrMentor ? <CommunityPage /> : <Navigate to="/" replace />} />
                <Route
                  path="/wellbeing"
                  element={isStudentOrMentor || user.role === 'counsellor' ? <WellbeingPage /> : <Navigate to="/" replace />}
                />
                <Route path="/campus-map" element={<CampusMapPage />} />
                <Route path="/events" element={canViewEvents ? <EventsPage /> : <Navigate to="/" replace />} />
                <Route path="/experiences" element={isStudentOrMentor ? <ExperiencesPage /> : <Navigate to="/" replace />} />
                <Route path="/staff-dashboard" element={isStaffOps ? <StaffDashboardPage /> : <Navigate to="/" replace />} />
                <Route path="/admin-analytics" element={canViewInsights ? <AdminAnalyticsPage /> : <Navigate to="/" replace />} />
                <Route path="/triage-lab" element={canViewTriageBench ? <TriageLabPage /> : <Navigate to="/" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </ErrorBoundary>
          </Layout>
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
