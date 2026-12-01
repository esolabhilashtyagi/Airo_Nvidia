import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../../api/services';
import type { DashboardOverview } from '../../types';
import { MetricCard } from '../../components/common/MetricCard';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import {
  ArrowRight, FileText, Award, Video, HelpCircle, UserRound, Target, X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const DashboardCharts = lazy(() => import('./DashboardCharts').then((module) => ({ default: module.DashboardCharts })));

function DeferredDashboardCharts(props: React.ComponentProps<typeof DashboardCharts>) {
  const container = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShouldLoad(true);
        observer.disconnect();
      }
    }, { rootMargin: '160px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={container} className="min-h-[20rem]">
      {shouldLoad ? <Suspense fallback={<div className="grid min-h-[20rem] place-items-center text-sm text-slate-500" role="status">Loading analytics charts…</div>}><DashboardCharts {...props} /></Suspense> : <div className="grid min-h-[20rem] place-items-center text-sm text-slate-500" aria-label="Analytics charts load when visible">Scroll to view your activity charts</div>}
    </div>
  );
}

const READINESS_PACE_THRESHOLDS = [
  { min: 75, label: 'Strong Pace', description: '75–100%: Strong evidence across evaluated areas.' },
  { min: 40, label: 'Active Pace', description: '40–74%: Active preparation with room to improve.' },
  { min: 1, label: 'Getting Started', description: '1–39%: Early evidence recorded.' },
  { min: 0, label: 'Baseline', description: '0%: Complete an assessment or upload a resume to build your estimate.' },
] as const;

function getReadinessPace(score: number) {
  return READINESS_PACE_THRESHOLDS.find((tier) => score >= tier.min) ?? READINESS_PACE_THRESHOLDS[3];
}

export const DashboardPage: React.FC = () => {
  const { user, profile } = useAuth();
  const onboardingCompleted = profile?.onboarding_completed;
  const profileIncomplete = user?.role === 'candidate' && !onboardingCompleted;
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showReadinessFlashcard, setShowReadinessFlashcard] = useState(false);
  const targetRole = profile?.target_role || overview?.target_role;

  useEffect(() => {
    if (profileIncomplete) return;
    let active = true;
    const loadDashboard = async () => {
      try {
        const [ovData, anData] = await Promise.all([
          dashboardApi.getOverview(),
          dashboardApi.getAnalytics(),
        ]);
        if (active) {
          setError(null);
          setOverview(ovData);
          setAnalytics(anData);
        }
      } catch (err: any) {
        if (active) setError(err.message || 'Failed to load dashboard overview');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    loadDashboard();
    return () => { active = false; };
  }, [user?.id, profileIncomplete]);

  if (isLoading) {
    return <LoadingSpinner size="lg" message="Loading candidate metrics and analytics..." />;
  }

  if (profileIncomplete) {
    return <section className="mx-auto max-w-2xl rounded-2xl border border-violet-200 bg-white p-8 text-center shadow-sm">
      <UserRound className="mx-auto h-10 w-10 text-violet-700" />
      <h1 className="mt-4 text-2xl font-bold text-slate-900">Complete your profile first</h1>
      <p className="mt-2 text-slate-600">Your learning plan, coach recommendations, and practice activities will be personalized after you finish the profile setup.</p>
      <Link to="/profile" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-violet-700 px-5 py-3 font-semibold text-white">Continue profile setup <ArrowRight className="h-4 w-4" /></Link>
    </section>;
  }

  if (error) {
    return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">Dashboard data could not be loaded: {error}</div>;
  }

  const getMetricHref = (title: string) => {
    const t = title.toLowerCase();
    if (t.includes('learning') || t.includes('module')) return '/modules';
    if (t.includes('resume')) return '/resume';
    if (t.includes('test')) return '/testing';
    if (t.includes('interview')) return '/interviews';
    if (t.includes('practice') || t.includes('question')) return '/question-bank';
    return undefined;
  };

  return (
    <div className="space-y-6">
      {/* Welcome & Target Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50/90 via-white to-indigo-50/70 p-5 text-slate-900 shadow-2xs shadow-violet-950/5">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 h-64 w-64 rounded-full bg-violet-200/25 blur-3xl" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="flex-1 max-w-3xl">
            <span className="sr-only">Career Preparation Overview</span>
            <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
              Welcome back, {user?.full_name?.split(' ')[0] || 'Candidate'}!
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm leading-5 sm:leading-6 text-slate-600">
              {targetRole
                ? <>Targeting <span className="font-semibold text-violet-800">{targetRole}</span>. </>
                : <><Link to="/profile" className="font-semibold text-violet-700 hover:underline">Add a target role</Link> to personalize your preparation. </>}
              Your preparation metrics are summarized below.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link
                to="/coach"
                className="group inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-all duration-200 hover:border-violet-300 hover:bg-violet-50/60 active:scale-[0.99]"
              >
                <span className="tracking-tight">Consult Career Coach</span>
              </Link>
              <Link
                to="/testing"
                className="group inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition-all duration-200 hover:border-violet-300 hover:bg-violet-50/60 active:scale-[0.99]"
              >
                <span className="tracking-tight">Take Assessment</span>
                <ArrowRight className="w-3.5 h-3.5 text-violet-700 stroke-[2.5] transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>

          {/* Quick Target Role Readiness Snapshot Widget (Click for Flashcard) */}
          <button
            type="button"
            onClick={() => setShowReadinessFlashcard(true)}
            className="shrink-0 flex items-center gap-3.5 rounded-xl border border-violet-200/90 bg-white/90 p-3.5 text-left shadow-2xs backdrop-blur-xs transition hover:border-violet-400 hover:bg-white sm:p-4 cursor-pointer"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-700 border border-violet-100">
              <Target className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Target Role Readiness · Click for flashcard
              </span>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-slate-900">
                  {overview?.interview_readiness_score ?? 0}%
                </span>
                {(() => {
                  const pace = getReadinessPace(overview?.interview_readiness_score ?? 0);
                  return (
                    <span
                      title={pace.description}
                      className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200/60"
                    >
                      {pace.label}
                    </span>
                  );
                })()}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {overview?.readiness_factors?.coverage_percent ?? 0}% evidence recorded
              </p>
              {(() => {
                const components = Object.values(overview?.readiness_factors?.components ?? {}).filter((c) => c.included && c.score_percent !== null && c.score_percent < 80);
                if (!components.length) return null;
                const drag = components.sort((a, b) => ((a.score_percent ?? 0) - (b.score_percent ?? 0)) || (b.weight_percent - a.weight_percent))[0];
                return (
                  <p className="mt-1 text-[11px] text-amber-800">
                    Biggest drag: {drag.label} {drag.score_percent}% ({drag.weight_percent}% weight).
                  </p>
                );
              })()}
            </div>
          </button>
        </div>
      </div>

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {overview?.metrics?.map((metric, i) => {
          const isReadiness = metric.title.toLowerCase().includes('interview readiness');
          const isLearning = metric.title.toLowerCase().includes('learning') || isReadiness;
          const title = isReadiness ? 'Learning Progress' : metric.title;
          const testsDone = Number(overview?.metrics?.find((m) => m.title.toLowerCase().includes('test'))?.value ?? 0);
          const interviewsDone = Number(overview?.metrics?.find((m) => m.title.toLowerCase().includes('interview'))?.value ?? 0);
          const practiceTotal = Number(analytics?.total_practice_count ?? 0);
          const modPct = Number(analytics?.module_completion_percentage ?? 0);
          const quizPct = testsDone > 0 || practiceTotal > 0 ? Math.min(100, testsDone * 50 + practiceTotal * 10) : 0;
          const mockPct = interviewsDone > 0 ? 100 : 0;
          const cumulativeLearningPct = Math.round((modPct + quizPct + mockPct) / 3);

          const value = isLearning
            ? `${cumulativeLearningPct}%`
            : metric.value;
          const changeText = isLearning
            ? `Modules ${Math.round(modPct)}% · Tests ${testsDone} · Mocks ${interviewsDone}`
            : metric.change_text;
          const iconName = isReadiness ? 'BookOpen' : metric.icon;

          const getInfoText = (cardTitle: string) => {
            const lower = cardTitle.toLowerCase();
            if (lower.includes('learning')) return 'Cumulative progress across learning modules, practice quizzes/tests, and mock interviews. Included in readiness: No (tracked separately).';
            if (lower.includes('resume')) return 'Cumulative average across all analyzed resumes. Included in readiness: Yes (25% weight).';
            if (lower.includes('test')) return 'Completed assessment performance. Included in readiness: Yes (30% weight).';
            if (lower.includes('interview')) return 'Completed mock interview evaluation score. Included in readiness: Yes (30% weight).';
            return undefined;
          };

          return (
            <MetricCard
              key={i}
              title={title}
              value={value}
              changeText={changeText}
              changeType={metric.change_type}
              iconName={iconName}
              infoText={getInfoText(title)}
              href={getMetricHref(title)}
            />
          );
        })}
      </div>

      <DeferredDashboardCharts
        weeklyActivity={analytics?.weekly_activity ?? []}
        activity14d={analytics?.activity_14d ?? []}
        monthlyActivity={analytics?.monthly_activity ?? []}
        scoreHistory={analytics?.score_history ?? []}
        totalPracticeCount={analytics?.total_practice_count ?? 0}
      />

      {/* Explainable Readiness Methodology Section */}
      <div id="readiness-calculator" className="scroll-mt-6 bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <div className="flex items-center gap-2 mb-2.5">
          <Award className="w-5 h-5 text-violet-700" />
          <h3 className="text-sm font-bold text-slate-900">How your readiness estimate is calculated</h3>
        </div>
        <p className="text-xs text-slate-500 mb-3.5">
          Weighted average of available evidence. Missing assessments are excluded, not counted as zero. Current evidence coverage: {overview?.readiness_factors?.coverage_percent ?? 0}%.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3.5">
          {Object.entries(overview?.readiness_factors?.components ?? {}).map(([key, component]) => (
            <div key={key} className="p-3 bg-slate-50/80 rounded-lg border border-slate-200/60">
              <span className="text-[11px] font-semibold text-slate-500 uppercase">{component.label} ({component.weight_percent}% weight)</span>
              <p className="text-sm font-bold text-slate-900 mt-1">{component.included ? `${component.score_percent}% · Included` : 'Not assessed · Excluded'}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{component.description}</p>
            </div>
          ))}
          <div className="p-3 bg-violet-50/50 rounded-lg border border-violet-200/60">
            <span className="text-[11px] font-semibold text-violet-800 uppercase">Learning progress</span>
            <p className="text-sm font-bold text-slate-900 mt-1">
              {analytics?.module_completion_percentage != null ? `${Math.round(analytics.module_completion_percentage)}%` : '0%'}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">Tracked separately, not part of this estimate.</p>
          </div>
        </div>
      </div>

      {/* Recommended Next Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-3">
              <FileText className="w-5 h-5" />
            </div>
            <h4 className="font-semibold text-slate-900 text-sm">Resume Intelligence</h4>
            <p className="text-xs text-slate-500 mt-1">Upload your resume for structured feedback and role-specific suggestions.</p>
          </div>
          <Link to="/resume" className="mt-4 text-xs font-bold text-violet-700 hover:text-violet-800 flex items-center gap-1.5">
            Open Resume Studio <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-lg bg-violet-50 text-violet-700 flex items-center justify-center mb-3">
              <HelpCircle className="w-5 h-5" />
            </div>
            <h4 className="font-semibold text-slate-900 text-sm">Centralized Question Bank</h4>
            <p className="text-xs text-slate-500 mt-1">Browse practice questions by industry, role, and difficulty.</p>
          </div>
          <Link to="/question-bank" className="mt-4 text-xs font-bold text-violet-700 hover:text-violet-800 flex items-center gap-1.5">
            Browse Questions <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-lg bg-violet-50 text-violet-700 flex items-center justify-center mb-3">
              <Video className="w-5 h-5" />
            </div>
            <h4 className="font-semibold text-slate-900 text-sm">Mock Interview</h4>
            <p className="text-xs text-slate-500 mt-1">Practice role-focused technical and behavioral interview questions.</p>
          </div>
          <Link to="/interviews" className="mt-4 text-xs font-bold text-violet-700 hover:text-violet-800 flex items-center gap-1.5">
            Launch Simulation <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {showReadinessFlashcard && (
        <div role="dialog" aria-modal="true" aria-labelledby="readiness-flashcard-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-700">Readiness Flashcard</p>
                <h2 id="readiness-flashcard-title" className="mt-0.5 text-xl font-bold text-slate-900">
                  Target Role Readiness: {overview?.interview_readiness_score ?? 0}%
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Computed from your My Profile baseline, cumulative Resume Score, Tests Completed, and Mock Interviews ({overview?.readiness_factors?.coverage_percent ?? 0}% evidence recorded).
                </p>
              </div>
              <button type="button" onClick={() => setShowReadinessFlashcard(false)} aria-label="Close readiness flashcard" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {Object.entries(overview?.readiness_factors?.components ?? {}).map(([key, component]) => (
                <div key={key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{component.label} ({component.weight_percent}% weight)</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${component.included ? 'bg-violet-100 text-violet-800' : 'bg-slate-200 text-slate-600'}`}>
                      {component.included ? `${component.score_percent}%` : 'Not assessed yet'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{component.description}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
              <Link to="/testing" onClick={() => setShowReadinessFlashcard(false)} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-800">
                Improve score in Testing <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button type="button" onClick={() => setShowReadinessFlashcard(false)} className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
