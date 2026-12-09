import { useEffect, useState } from 'react';
import {
  Bot,
  BookOpen,
  Target,
  Sparkles,
  Lightbulb,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  BrainCircuit,
  Compass,
  ArrowRight
} from 'lucide-react';

const PREPARATION_STEPS = [
  { id: 1, label: 'Candidate Profile & Role Context', detail: 'Aligning target role competencies...' },
  { id: 2, label: 'Skill Gap & Strength Matrix', detail: 'Evaluating assessed evidence vs requirements...' },
  { id: 3, label: 'Curating Learning Roadmap', detail: 'Sequencing published modules & milestone tasks...' },
  { id: 4, label: 'Initializing AI Career Coach', detail: 'Warming up personalized guidance session...' },
];

const COACHING_TIPS = [
  {
    category: 'Behavioral Interviews',
    title: 'The 70/30 STAR Rule',
    tip: 'In behavioral responses, spend 70% of your time explaining the specific Actions you drove and the measurable Results, keeping Situation & Task brief.',
  },
  {
    category: 'System Design',
    title: 'Clarify Scope Before Architecture',
    tip: 'Always define functional & non-functional requirements, traffic volume (RPS, storage), and latency SLAs before drawing databases or load balancers.',
  },
  {
    category: 'Coding & Problem Solving',
    title: 'Think Out Loud Early',
    tip: 'State brute-force complexity first, identify the computational bottleneck, and propose an optimized strategy before writing any code.',
  },
  {
    category: 'Career Coach Synergy',
    title: 'Personalized Roadmap Milestones',
    tip: 'Ask the coach: "What are my top 3 missing skills for my target role, and which module should I tackle first this week?"',
  },
  {
    category: 'Resume & Evidence',
    title: 'Quantify Every Achievement Bullet',
    tip: 'Pair technical responsibilities with business impact (e.g., "Reduced P99 latency by 42% by introducing Redis caching layer").',
  },
];

interface CoachLoadingWorkspaceProps {
  onSelectPrompt?: (prompt: string) => void;
}

export function CoachLoadingWorkspace({ onSelectPrompt }: CoachLoadingWorkspaceProps) {
  const [tipIndex, setTipIndex] = useState(0);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [progress, setProgress] = useState(18);

  useEffect(() => {
    const stepInterval = setInterval(() => {
      setActiveStepIndex((prev) => {
        if (prev >= PREPARATION_STEPS.length - 1) {
          return PREPARATION_STEPS.length - 1;
        }
        return prev + 1;
      });
    }, 350);

    const progressInterval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 98) return 98;
        return Math.min(prev + Math.floor(Math.random() * 12) + 8, 98);
      });
    }, 120);

    const tipInterval = setInterval(() => {
      setTipIndex((prev) => (prev + 1) % COACHING_TIPS.length);
    }, 2500);

    return () => {
      clearInterval(stepInterval);
      clearInterval(progressInterval);
      clearInterval(tipInterval);
    };
  }, []);

  const nextTip = () => {
    setTipIndex((prev) => (prev + 1) % COACHING_TIPS.length);
  };

  const prevTip = () => {
    setTipIndex((prev) => (prev - 1 + COACHING_TIPS.length) % COACHING_TIPS.length);
  };

  const currentTip = COACHING_TIPS[tipIndex];

  return (
    <section className="space-y-6 animate-fadeIn" aria-busy="true" aria-live="polite">
      {/* Dynamic Header with Interactive Progress & Live Indicator */}
      <div className="relative overflow-hidden rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50/90 via-white to-indigo-50/70 p-5 sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75"></span>
                <span className="relative inline-flex h-3 w-3 rounded-full bg-violet-600"></span>
              </span>
              <span className="rounded-full bg-violet-100/90 px-3 py-0.5 text-xs font-semibold text-violet-800">
                AI Coach Engine Syncing
              </span>
            </div>

            {/* Exact text required by integration & tests */}
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Loading your coaching workspace…
            </h1>
            <p className="max-w-2xl text-sm leading-6 text-slate-600">
              Personalizing your career analysis, dynamic roadmap milestones, and coaching assistant with your real profile evidence.
            </p>
          </div>

          {/* Interactive Progress Meter */}
          <div className="min-w-[260px] rounded-xl border border-violet-200/60 bg-white/90 p-4 backdrop-blur-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span className="flex items-center gap-1.5 font-semibold text-violet-800">
                <BrainCircuit className="h-4 w-4 animate-pulse text-violet-700" />
                Workspace Readiness
              </span>
              <span className="font-bold text-violet-700">{progress}%</span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-violet-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 transition-all duration-300 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-500 truncate">
              {PREPARATION_STEPS[activeStepIndex].detail}
            </p>
          </div>
        </div>

        {/* Dynamic Multi-Step Pipeline Indicator */}
        <div className="mt-6 border-t border-violet-100/80 pt-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {PREPARATION_STEPS.map((step, idx) => {
              const isPast = idx < activeStepIndex;
              const isCurrent = idx === activeStepIndex;
              return (
                <div
                  key={step.id}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs transition-colors ${
                    isCurrent
                      ? 'bg-violet-100/90 font-semibold text-violet-900 ring-1 ring-violet-300'
                      : isPast
                      ? 'bg-white/80 text-slate-700'
                      : 'bg-white/40 text-slate-400'
                  }`}
                >
                  {isPast ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : isCurrent ? (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                      <span className="h-2.5 w-2.5 rounded-full bg-violet-600 animate-ping" />
                    </span>
                  ) : (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                  )}
                  <span className="truncate">{step.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive "Tip of the Moment" Widget to keep users actively engaged */}
      <div className="rounded-xl border border-amber-200/80 bg-gradient-to-r from-amber-50/70 via-white to-violet-50/40 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-amber-100 p-2 text-amber-700">
              <Lightbulb className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  {currentTip.category}
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-xs font-semibold text-slate-800">{currentTip.title}</span>
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-600">{currentTip.tip}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
            <button
              type="button"
              onClick={prevTip}
              aria-label="Previous insight"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-[11px] font-medium text-slate-500">
              {tipIndex + 1}/{COACHING_TIPS.length}
            </span>
            <button
              type="button"
              onClick={nextTip}
              aria-label="Next insight"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Skeleton Workspace Layout */}
      <div className="grid gap-5 xl:grid-cols-2">
        {/* Skeleton Card 1: Skill Analysis */}
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-violet-100 p-2 text-violet-700">
                <Target className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">Skill analysis</h2>
                <p className="text-xs text-slate-500">Synthesizing role requirements & competencies</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-medium text-violet-700">
              <Sparkles className="h-3 w-3 animate-spin" />
              Analyzing
            </span>
          </div>

          <div className="mt-4 space-y-3">
            <div className="h-4 w-5/6 rounded-md bg-slate-200/70 animate-pulse" />
            <div className="h-4 w-3/4 rounded-md bg-slate-200/50 animate-pulse" />
          </div>

          <div className="mt-5">
            <span className="text-xs font-semibold text-slate-700">Self-reported & extracted skills</span>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {['System Architecture', 'API Development', 'Database Design', 'Cloud Deployments', 'Algorithms'].map(
                (mockSkill) => (
                  <span
                    key={mockSkill}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600 animate-pulse"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
                    {mockSkill}
                  </span>
                )
              )}
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            <span className="text-xs font-semibold text-slate-700">Learning Priorities</span>
            {[1, 2].map((i) => (
              <div key={i} className="rounded-lg border border-violet-100 bg-violet-50/50 p-3">
                <div className="h-3.5 w-1/3 rounded-sm bg-violet-200 animate-pulse" />
                <div className="mt-2 h-3 w-4/5 rounded-sm bg-slate-200 animate-pulse" />
              </div>
            ))}
          </div>
        </article>

        {/* Skeleton Card 2: Learning Roadmap Preview */}
        <article className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-violet-100 p-2 text-violet-700">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">Learning roadmap</h2>
                <p className="text-xs text-slate-500">Curating published modules and milestones</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
              <Compass className="h-3 w-3 animate-pulse" />
              Sequencing
            </span>
          </div>

          <div className="mt-4 space-y-2">
            <div className="h-5 w-2/5 rounded-md bg-slate-200 animate-pulse" />
            <div className="h-3 w-3/5 rounded-md bg-slate-100 animate-pulse" />
          </div>

          <div className="mt-5 space-y-2.5">
            {[
              { title: 'Core Architectural Fundamentals', tag: 'Module 1' },
              { title: 'Applied Scalability & High-Throughput Caching', tag: 'Module 2' },
              { title: 'Role Specific Interview Simulation', tag: 'Milestone' },
            ].map((task, idx) => (
              <div
                key={task.title}
                className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 p-3"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-5 w-5 items-center justify-center rounded-md border border-slate-300 bg-white">
                    <span className="text-[10px] font-bold text-slate-400">{idx + 1}</span>
                  </div>
                  <div>
                    <span className="text-sm font-medium text-slate-800">{task.title}</span>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-800">
                        {task.tag}
                      </span>
                      <span className="text-[11px] text-slate-400">Personalized sequence</span>
                    </div>
                  </div>
                </div>
                <div className="h-4 w-4 rounded-full bg-slate-200 animate-pulse" />
              </div>
            ))}
          </div>
        </article>
      </div>

      {/* Skeleton Card 3: Interactive Career Coach Chat Container */}
      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <Bot className="h-5 w-5 stroke-[2.5]" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-slate-900">Career Coach</h2>
                <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
                  Readying Context
                </span>
              </div>
              <p className="text-xs text-slate-500">Private mentor calibrated to your career profile</p>
            </div>
          </div>
        </div>

        {/* Live typing / warming up message bubble */}
        <div className="space-y-4 bg-gradient-to-b from-slate-50/80 to-white p-5 sm:p-5">
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-violet-100 bg-white p-4">
              <div className="flex items-center gap-2 text-violet-700">
                <Bot className="h-4 w-4 stroke-[2.5]" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-violet-800">
                  Coach is ready to assist
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-2 text-sm text-slate-600">
                <span>Connecting live intelligence with your role goals</span>
                <span className="inline-flex space-x-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-600 animate-bounce [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-600 animate-bounce [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-600 animate-bounce" />
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Starter Prompt Pills */}
          <div className="pt-2">
            <p className="text-xs font-semibold text-slate-500 mb-2.5 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-violet-600" />
              Try asking these once loaded (click to preview):
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                'What are my biggest skill gaps for this target role?',
                'Which learning module should I start with today?',
                'Give me a 30-day preparation schedule',
                'Simulate a behavioral interview question',
              ].map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => onSelectPrompt?.(starter)}
                  className="group flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-900"
                >
                  <span>{starter}</span>
                  <ArrowRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100 text-violet-600" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Disabled / readying form preview */}
        <div className="border-t border-slate-200 bg-slate-50/50 p-4 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-400 shadow-inner">
              Workspace is initializing...
            </div>
            <button
              disabled
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700/50 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Send message
            </button>
          </div>
        </div>
      </article>
    </section>
  );
}
