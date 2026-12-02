import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi, modulesApi } from '../../api/services';
import type { DashboardOverview, Module } from '../../types';
import { MetricCard } from '../../components/common/MetricCard';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import {
  ArrowRight, FileText, Award, Video, HelpCircle, UserRound, Target, X,
  BookOpen, ChevronLeft, ChevronRight, Search, Sparkles, CheckCircle2, Clock3
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getModuleThumbnail } from '../../utils/moduleThumbnail';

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
  const [learningModules, setLearningModules] = useState<Module[]>([]);
  const [moduleSearch, setModuleSearch] = useState('');
  const [modulePageStart, setModulePageStart] = useState(0);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const targetRole = profile?.target_role || overview?.target_role;

  useEffect(() => {
    if (profileIncomplete) return;
    let active = true;
    const loadDashboard = async () => {
      try {
        const [ovData, anData, modsData] = await Promise.all([
          dashboardApi.getOverview(),
          dashboardApi.getAnalytics(),
          modulesApi?.listModules ? modulesApi.listModules().catch(() => []) : Promise.resolve([]),
        ]);
        if (active) {
          setError(null);
          setOverview(ovData);
          setAnalytics(anData);
          setLearningModules(Array.isArray(modsData) ? modsData : []);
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
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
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
              variant="compact"
              accent={i === 0}
            />
          );
        })}
      </div>

      {/* Continue My Learning (Dynamic Modules Showcase & Search) */}
      {(() => {
        const userKey = user?.id || 'anon';
        let storedTopics: Array<{ broad_topic: string; overview?: string; ai_generated?: boolean; subtopics?: unknown[] }> = [];
        let dismissedIds: string[] = [];
        let completedSubtopicsMap: Record<string, number[]> = {};
        try {
          const rawTopics = localStorage.getItem(`aairo_explored_topics_v2_${userKey}`);
          if (rawTopics) {
            const parsed = JSON.parse(rawTopics);
            if (Array.isArray(parsed)) storedTopics = parsed;
          }
          const rawDismissed = localStorage.getItem(`aairo_dismissed_modules_v2_${userKey}`);
          if (rawDismissed) {
            const parsed = JSON.parse(rawDismissed);
            if (Array.isArray(parsed)) dismissedIds = parsed;
          }
          const rawCompleted = localStorage.getItem(`aairo_completed_subtopics_v2_${userKey}`);
          if (rawCompleted) {
            const parsed = JSON.parse(rawCompleted);
            if (parsed && typeof parsed === 'object') completedSubtopicsMap = parsed;
          }
        } catch {
          // ignore localStorage read errors
        }

        type LearningCardItem = {
          id: string;
          title: string;
          description: string;
          difficulty: string;
          subtitle: string;
          completionPercentage: number;
          href: string;
        };

        const topicItems: LearningCardItem[] = storedTopics
          .filter((t) => Boolean(t?.broad_topic))
          .map((t) => {
            const subCount = Array.isArray(t.subtopics) ? t.subtopics.length : 0;
            const doneCount = Array.isArray(completedSubtopicsMap[t.broad_topic]) ? completedSubtopicsMap[t.broad_topic].length : 0;
            const topicPct = subCount > 0 ? Math.min(100, Math.round((doneCount / subCount) * 100)) : 0;
            return {
              id: `topic:${t.broad_topic}`,
              title: t.broad_topic,
              description: t.overview || '',
              difficulty: t.ai_generated ? 'AI Topic' : 'Topic',
              subtitle: `${t.ai_generated ? 'AI Topic' : 'Topic'}: ${subCount} ${subCount === 1 ? 'subtopic' : 'subtopics'}`,
              completionPercentage: topicPct,
              href: `/modules?q=${encodeURIComponent(t.broad_topic)}`,
            };
          });

        const publishedItems: LearningCardItem[] = learningModules
          .filter((m) => !dismissedIds.includes(m.id))
          .map((m) => {
            const lessonCount = m.lessons?.length ?? 0;
            return {
              id: m.id,
              title: m.title,
              description: m.description || '',
              difficulty: m.difficulty || 'Intermediate',
              subtitle: `${m.difficulty || 'Intermediate'}: ${lessonCount} ${lessonCount === 1 ? 'lesson' : 'lessons'}`,
              completionPercentage: Math.round(m.completion_percentage ?? 0),
              href: `/modules?q=${encodeURIComponent(m.title)}`,
            };
          });

        const allCombined: LearningCardItem[] = [...topicItems, ...publishedItems];
        const combinedModules: LearningCardItem[] = [
          ...allCombined.filter((m) => m.completionPercentage < 100),
          ...allCombined.filter((m) => m.completionPercentage >= 100),
        ];
        const q = moduleSearch.trim().toLowerCase();
        const filteredModules = q
          ? combinedModules.filter(
            (m) =>
              m.title.toLowerCase().includes(q) ||
              m.description.toLowerCase().includes(q) ||
              m.difficulty.toLowerCase().includes(q)
          )
          : combinedModules;
        const pageSize = 6;
        const maxStart = Math.max(0, filteredModules.length - pageSize);
        const safeStart = Math.min(modulePageStart, maxStart);
        const visibleModules = filteredModules.slice(safeStart, safeStart + pageSize);

        return (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                  Continue My Learning
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Continue published modules and track progress lesson by lesson.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative flex-1 sm:w-64 sm:flex-none">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={moduleSearch}
                    onChange={(e) => {
                      setModuleSearch(e.target.value);
                      setModulePageStart(0);
                    }}
                    placeholder="Search modules (e.g. DSA)..."
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  />
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous modules"
                    disabled={safeStart <= 0}
                    onClick={() => setModulePageStart((prev) => Math.max(0, prev - 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next modules"
                    disabled={safeStart >= maxStart}
                    onClick={() => setModulePageStart((prev) => Math.min(maxStart, prev + 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-violet-200 bg-white text-violet-700 transition hover:bg-violet-50 disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {visibleModules.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleModules.map((mod) => {
                  const pct = mod.completionPercentage;
                  const isSelected = selectedModuleId === mod.id;
                  return (
                    <article
                      key={mod.id}
                      onClick={() => setSelectedModuleId(mod.id)}
                      className={`group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border p-4 transition-all duration-300 ease-out hover:border-purple-200/90 hover:shadow-[0_12px_32px_-8px_rgba(126,34,206,0.22)] focus-within:border-purple-200/90 focus-within:shadow-[0_12px_32px_-8px_rgba(126,34,206,0.22)] ${
                        isSelected
                          ? 'border-purple-200/90 bg-white shadow-[0_12px_32px_-8px_rgba(126,34,206,0.22)]'
                          : 'border-slate-200/70 bg-[#F3F4F6] shadow-[0_4px_20px_rgba(15,23,42,0.035)]'
                      }`}
                    >
                      {/* Smooth pinkish-lavender radial top glow on click/select or hover */}
                      <div
                        className={`pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(232,121,249,0.22),_rgba(167,139,250,0.12)_50%,_#fdfaff_100%)] transition-opacity duration-300 ease-out ${
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                        }`}
                      />

                      <div className="relative z-10">
                        {/* Visual Banner */}
                        <div className="relative h-36 w-full overflow-hidden rounded-xl bg-[#0a0b0d]">
                          <img
                            src={getModuleThumbnail(mod.title)}
                            alt={mod.title}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = '/module-banner.png';
                            }}
                            className={`absolute inset-0 h-full w-full origin-center object-contain object-center transition-transform duration-500 ease-out ${
                              isSelected ? 'scale-110' : 'group-hover:scale-110'
                            }`}
                          />
                        </div>

                        <h3 className="mt-3.5 line-clamp-2 text-base font-bold leading-snug text-slate-900">
                          {mod.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {mod.subtitle}
                        </p>

                        <div className="mt-3.5">
                          <div
                            className={`h-1.5 w-full overflow-hidden rounded-full transition-all duration-300 ease-out ${
                              isSelected ? 'bg-slate-400/70' : 'bg-slate-200 group-hover:bg-slate-400/70'
                            }`}
                          >
                            <div
                              className="h-full rounded-full bg-[#6F2DBD] transition-all duration-300 ease-out"
                              style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] font-medium text-slate-600">
                            {pct}% Complete
                          </p>
                        </div>
                      </div>

                      <Link
                        to={mod.href}
                        onClick={(e) => e.stopPropagation()}
                        className={`relative z-10 mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-300 ease-out ${
                          isSelected
                            ? 'bg-[#8A36A7] text-white shadow-md shadow-purple-500/25'
                            : 'bg-transparent text-[#8A36A7] group-hover:bg-[#8A36A7] group-hover:text-white group-hover:shadow-md group-hover:shadow-purple-500/25 focus-visible:bg-[#8A36A7] focus-visible:text-white'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5 transition-all duration-300 ease-out" />
                        <span>Continue</span>
                      </Link>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="text-sm font-semibold text-slate-800">
                  {moduleSearch.trim()
                    ? `No published module matched "${moduleSearch.trim()}".`
                    : 'No published learning modules yet.'}
                </p>
                <Link
                  to="/modules"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-800 transition"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {moduleSearch.trim()
                      ? `Explore "${moduleSearch.trim()}" in Learning Modules`
                      : 'Explore Topics in Learning Modules'}
                  </span>
                </Link>
              </div>
            )}
          </section>
        );
      })()}

      <DeferredDashboardCharts
        weeklyActivity={analytics?.weekly_activity ?? []}
        activity14d={analytics?.activity_14d ?? []}
        monthlyActivity={analytics?.monthly_activity ?? []}
        scoreHistory={analytics?.score_history ?? []}
        totalPracticeCount={analytics?.total_practice_count ?? 0}
      />

      {/* Explainable Readiness Methodology Section */}
      <div id="readiness-calculator" className="scroll-mt-6 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-violet-700" />
            <h3 className="text-sm sm:text-base font-bold text-slate-900">How your readiness estimate is calculated</h3>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-200/70">
            Weighted Average
          </span>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Weighted average of available evidence. Missing assessments are excluded, not counted as zero. Current evidence coverage: {overview?.readiness_factors?.coverage_percent ?? 0}%.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {Object.entries(overview?.readiness_factors?.components ?? {}).map(([key, component]) => {
            const pct = component.included && component.score_percent !== null ? Math.round(component.score_percent) : 0;
            return (
              <div key={key} className="flex flex-col justify-between p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/70">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800 uppercase leading-tight">{component.label}</span>
                    <span className="shrink-0 text-[10px] font-semibold text-slate-500">{component.weight_percent}% weight</span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full ${component.included ? 'bg-emerald-500' : 'bg-slate-300'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className={`text-[11px] font-bold ${component.included ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {component.included ? `${component.score_percent}%` : '—'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">{component.description}</p>
                </div>
                <p className={`mt-2.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase ${component.included ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {component.included ? <CheckCircle2 className="h-3 w-3" /> : <Clock3 className="h-3 w-3" />}
                  <span>{component.included ? `${component.score_percent}% · Included` : 'Not assessed · Excluded'}</span>
                </p>
              </div>
            );
          })}
          <div className="flex flex-col justify-between p-3.5 bg-violet-50/50 rounded-xl border border-violet-200/60">
            <div>
              <span className="text-[11px] font-bold text-violet-800 uppercase">Learning progress</span>
              <p className="text-sm font-bold text-slate-900 mt-2">
                {analytics?.module_completion_percentage != null ? `${Math.round(analytics.module_completion_percentage)}%` : '0%'}
              </p>
              <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">Tracked separately, not part of this estimate.</p>
            </div>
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
