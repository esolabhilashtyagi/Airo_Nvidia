import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthLayout } from './layouts/AuthLayout';
import { DashboardLayout } from './layouts/DashboardLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { LoadingSpinner } from './components/common/LoadingSpinner';
import { RouteErrorBoundary } from './components/common/RouteErrorBoundary';

const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const OnboardingWizard = lazy(() => import('./pages/onboarding/OnboardingWizard').then((module) => ({ default: module.OnboardingWizard })));
const ResumeLibraryPage = lazy(() => import('./pages/resume/ResumeLibraryPage').then((module) => ({ default: module.ResumeLibraryPage })));
const ResumeDetailPage = lazy(() => import('./pages/resume/ResumeDetailPage').then((module) => ({ default: module.ResumeDetailPage })));
const QuestionBankPage = lazy(() => import('./pages/questions/QuestionBankPage').then((module) => ({ default: module.QuestionBankPage })));
const ModulesPage = lazy(() => import('./pages/modules/ModulesPage').then((module) => ({ default: module.ModulesPage })));
const QuestionManagementPage = lazy(() => import('./pages/admin/QuestionManagementPage').then((module) => ({ default: module.QuestionManagementPage })));
const CoachPage = lazy(() => import('./pages/coach/CoachPage').then((module) => ({ default: module.CoachPage })));
const TestingPage = lazy(() => import('./pages/testing/TestingPage').then((module) => ({ default: module.TestingPage })));
const InterviewPage = lazy(() => import('./pages/interviews/InterviewPage').then((module) => ({ default: module.InterviewPage })));
const AdminConsolePage = lazy(() => import('./pages/admin/AdminConsolePage').then((module) => ({ default: module.AdminConsolePage })));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage').then((module) => ({ default: module.ReportsPage })));
const ModuleManagementPage = lazy(() => import('./pages/admin/ModuleManagementPage').then((module) => ({ default: module.ModuleManagementPage })));
const QuestionTaxonomyPage = lazy(() => import('./pages/admin/QuestionTaxonomyPage').then((module) => ({ default: module.QuestionTaxonomyPage })));

const ROUTE_TITLES: Array<[RegExp, string]> = [
  [/^\/login$/, 'Sign In — AAIRO'],
  [/^\/start$/, 'Starting Onboarding — AAIRO'],
  [/^\/register$/, 'Create Account — AAIRO'],
  [/^\/forgot-password$/, 'Forgot Password — AAIRO'],
  [/^\/reset-password$/, 'Reset Password — AAIRO'],
  [/^\/dashboard$/, 'Overview — AAIRO'],
  [/^\/onboarding$/, 'Candidate Setup — AAIRO'],
  [/^\/profile$/, 'Candidate Profile — AAIRO'],
  [/^\/resume(?:\/.*)?$/, 'Resume Studio — AAIRO'],
  [/^\/question-bank$/, 'Question Bank — AAIRO'],
  [/^\/modules$/, 'Learning Modules — AAIRO'],
  [/^\/coach$|^\/roadmap$/, 'Career Coach — AAIRO'],
  [/^\/testing$/, 'Timed Assessments — AAIRO'],
  [/^\/interviews$/, 'Mock Interviews — AAIRO'],
  [/^\/reports$/, 'Reports — AAIRO'],
  [/^\/admin(?:\/.*)?$/, 'Admin Console — AAIRO'],
];

function RouteTitleSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    const match = ROUTE_TITLES.find(([pattern]) => pattern.test(pathname));
    document.title = match ? match[1] : 'Candidate Dashboard AAIRO';
  }, [pathname]);
  return null;
}

function UnavailablePage() {
  const location = useLocation();
  return (
    <section className="mx-auto my-12 max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-widest text-violet-700">404</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Page not found</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        We couldn&apos;t find a page at <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{location.pathname}</code>.
      </p>
      <Link
        className="mt-6 inline-flex items-center justify-center rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800"
        to="/dashboard"
      >
        Return to dashboard
      </Link>
    </section>
  );
}

function InstantOnboardingEntry() {
  const { startGuest } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void startGuest()
      .then(() => navigate('/profile', { replace: true }))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not start instant onboarding.'));
  }, [startGuest, navigate]);

  if (error) {
    return (
      <section className="mx-auto my-12 max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-lg font-bold text-slate-900">Could not start workspace</h1>
        <p className="mt-2 text-sm text-rose-700">{error}</p>
        <Link to="/login" className="mt-5 inline-flex rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white">
          Go to sign in
        </Link>
      </section>
    );
  }
  return <div className="flex min-h-screen items-center justify-center"><LoadingSpinner size="lg" message="Preparing your AAIRO onboarding workspace..." /></div>;
}

export default function App() {
  return (
    <BrowserRouter>
      <RouteTitleSync />
      <AuthProvider>
        <RouteErrorBoundary>
          <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><LoadingSpinner size="lg" message="Loading your workspace..." /></div>}>
            <Routes>
              <Route element={<AuthLayout />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
              </Route>
              <Route path="/start" element={<InstantOnboardingEntry />} />
              <Route element={<DashboardLayout />}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/onboarding" element={<OnboardingWizard />} />
                <Route path="/profile" element={<OnboardingWizard />} />
                <Route path="/resume" element={<ResumeLibraryPage />} />
                <Route path="/resume/:resumeId" element={<ResumeDetailPage />} />
                <Route path="/resume/:resumeId/analysis" element={<ResumeDetailPage />} />
                <Route path="/resume/:resumeId/enhancement" element={<ResumeDetailPage />} />
                <Route path="/resume/:resumeId/versions" element={<ResumeDetailPage />} />
                <Route path="/question-bank" element={<QuestionBankPage />} />
                <Route path="/modules" element={<ModulesPage />} />
                <Route path="/admin/questions" element={<QuestionManagementPage />} />
                <Route path="/coach" element={<CoachPage />} />
                <Route path="/roadmap" element={<CoachPage />} />
                <Route path="/testing" element={<TestingPage />} />
                <Route path="/interviews" element={<InterviewPage />} />
                <Route path="/admin" element={<AdminConsolePage />} />
                <Route path="/admin/modules" element={<ModuleManagementPage />} />
                <Route path="/admin/question-taxonomy" element={<QuestionTaxonomyPage />} />
                <Route path="/reports" element={<ReportsPage />} />
              </Route>
              <Route path="*" element={<UnavailablePage />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </AuthProvider>
    </BrowserRouter>
  );
}
