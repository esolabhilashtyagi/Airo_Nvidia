import { useState } from 'react';
import {
  BookOpen,
  GraduationCap,
  Sparkles,
  Lightbulb,
  PlayCircle,
  FileText,
  Clock3,
  CheckCircle2,
  ChevronRight,
  ChevronLeft
} from 'lucide-react';

const MODULE_TIPS = [
  {
    topic: 'Active Recall',
    title: 'Self-Testing Beats Rereading',
    description: 'After reading a module or subtopic, close the tab and write down 3 key concepts from memory before moving to the next subtopic.',
  },
  {
    topic: 'Micro-Learning',
    title: 'The 25-Minute Focus Block',
    description: 'Work through one subtopic lesson in a single Pomodoro block. Shorter, high-intensity learning sprints improve retention by up to 40%.',
  },
  {
    topic: 'Hands-on Coding',
    title: 'Build to Understand',
    description: 'Don’t just watch tutorial videos. Clone or reproduce code examples locally to build muscle memory and identify edge cases.',
  },
];

export function ModulesLoadingWorkspace() {
  const [tipIndex, setTipIndex] = useState(0);

  const nextTip = () => setTipIndex((prev) => (prev + 1) % MODULE_TIPS.length);
  const prevTip = () => setTipIndex((prev) => (prev - 1 + MODULE_TIPS.length) % MODULE_TIPS.length);
  const tip = MODULE_TIPS[tipIndex];

  return (
    <div className="space-y-6 animate-fadeIn" aria-busy="true" aria-live="polite">
      {/* Interactive Loading Header Banner */}
      <div className="rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50/80 via-white to-indigo-50/60 p-6 shadow-xs sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75"></span>
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-violet-600"></span>
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-violet-800">
                Learning Catalog
              </span>
            </div>
            {/* Exact text maintained */}
            <h2 className="mt-1.5 text-2xl font-bold text-slate-900 sm:text-3xl">
              Loading your modules…
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Aligning published technical modules and topic resources to your target role competencies.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-violet-200/80 bg-white/90 px-4 py-2.5 shadow-2xs">
            <Sparkles className="h-4 w-4 animate-spin text-violet-700" />
            <div className="text-xs">
              <span className="font-semibold text-slate-800">Structuring Lessons</span>
              <p className="text-[11px] text-slate-500">Checking completion records...</p>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Micro-Tip Widget */}
      <div className="rounded-xl border border-amber-200/80 bg-gradient-to-r from-amber-50/60 via-white to-violet-50/30 p-4 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-amber-100 p-2 text-amber-700">
              <Lightbulb className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">{tip.topic}</span>
                <span className="text-slate-300">•</span>
                <span className="text-xs font-semibold text-slate-800">{tip.title}</span>
              </div>
              <p className="mt-1 text-xs text-slate-600 leading-5">{tip.description}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
            <button
              type="button"
              onClick={prevTip}
              aria-label="Previous tip"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-[11px] font-medium text-slate-500">
              {tipIndex + 1}/{MODULE_TIPS.length}
            </span>
            <button
              type="button"
              onClick={nextTip}
              aria-label="Next tip"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive 2-Column Skeleton Grid */}
      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Left Column: Shimmering Module Cards */}
        <div className="space-y-3">
          {[1, 2, 3].map((item) => (
            <div key={item} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="h-4 w-3/5 rounded-md bg-slate-200 animate-pulse" />
                <span className="h-2 w-2 rounded-full bg-violet-400" />
              </div>
              <div className="mt-2.5 h-3 w-4/5 rounded-md bg-slate-100 animate-pulse" />
              <div className="mt-4 flex items-center justify-between">
                <div className="h-3 w-16 rounded-md bg-slate-200 animate-pulse" />
                <div className="h-3 w-12 rounded-md bg-violet-100 animate-pulse" />
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-violet-500/40 animate-pulse" style={{ width: `${item * 30}%` }} />
              </div>
            </div>
          ))}
        </div>

        {/* Right Column: Detailed Module Preview Skeleton */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
            <div>
              <div className="h-6 w-64 rounded-md bg-slate-200 animate-pulse" />
              <div className="mt-2 h-4 w-96 max-w-full rounded-md bg-slate-100 animate-pulse" />
            </div>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
                <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                Calculating duration...
              </span>
            </div>
          </div>

          {/* Animated Resource Tabs Skeleton */}
          <div className="mt-5 flex items-center gap-2 border-b border-slate-200 pb-3">
            <span className="flex items-center gap-1.5 rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700">
              <PlayCircle className="h-4 w-4" /> Videos
            </span>
            <span className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500">
              <FileText className="h-4 w-4" /> Articles & Docs
            </span>
            <span className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500">
              <GraduationCap className="h-4 w-4" /> Deep Dives
            </span>
          </div>

          {/* Lessons / Subtopics Skeleton */}
          <div className="mt-5 space-y-3">
            {[1, 2, 3].map((lesson) => (
              <div
                key={lesson}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 p-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="h-5 w-5 rounded-md border border-slate-200 bg-white" />
                  <div>
                    <div className="h-4 w-48 rounded-md bg-slate-200 animate-pulse" />
                    <div className="mt-1 h-3 w-32 rounded-md bg-slate-100 animate-pulse" />
                  </div>
                </div>
                <div className="h-6 w-20 rounded-md bg-slate-200/70 animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
