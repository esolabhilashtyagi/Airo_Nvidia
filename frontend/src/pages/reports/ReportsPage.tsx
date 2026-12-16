import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, Award, BookOpenCheck, ChartNoAxesCombined, ClipboardCheck, Target } from 'lucide-react';
import { dashboardApi } from '../../api/services';

type Analytics = {
  weekly_activity: Array<{ day: string; questions: number; minutes?: number | null }>;
  score_history: Array<{
    date: string;
    timestamp?: string | null;
    score: number;
    type: string;
    attempt_id?: string | null;
    title?: string | null;
    passed?: boolean | null;
  }>;
  topic_performance: Array<{ topic: string; proficiency?: number | null; total_questions: number }>;
  module_completion_percentage: number;
  total_practice_count: number;
};

function formatCompletedAt(timestamp?: string | null, legacyDate?: string) {
  const parsed = timestamp ? new Date(timestamp) : legacyDate ? new Date(legacyDate) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return legacyDate || 'Time unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
}

function MetricCard({ icon: Icon, label, value, hint, to }: { icon: typeof Activity; label: string; value: string | number; hint: string; to: string }) {
  return (
    <Link
      to={to}
      className="group block rounded-2xl border border-slate-200 bg-white p-5 shadow-slate-900/[0.03] transition-all hover:border-violet-300 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500 group-hover:text-violet-700 transition-colors">{label}</p>
          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
        </div>
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-violet-50 text-violet-700 group-hover:bg-violet-100 transition-colors">
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-xs leading-5 text-slate-500">{hint}</p>
        <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-violet-700 transition-colors" />
      </div>
    </Link>
  );
}

export function ReportsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { void dashboardApi.getAnalytics().then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Reports could not be loaded.')); }, []);
  const maxDay = Math.max(1, ...(data?.weekly_activity.map((item) => item.questions) ?? []));

  return <main className="space-y-6">
    <header className="rounded-2xl border border-violet-100 bg-gradient-to-br from-white via-white to-violet-50/80 p-5 sm:p-8">
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-bold tracking-tight text-slate-950">Performance reports</h1><p className="mt-2 max-w-none text-sm leading-6 text-slate-600 sm:whitespace-nowrap xl:whitespace-normal">A clear view of your practice activity, topic results, and completed evaluations.</p></div><span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"><ChartNoAxesCombined className="h-4 w-4 text-violet-700" />Saved activity only</span></div>
    </header>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
    {!data && !error && <p className="rounded-xl border border-slate-200 bg-white p-5 text-slate-600">Loading your reports…</p>}
    {data && <>
      <section aria-label="Progress summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard icon={ClipboardCheck} label="Practice responses" value={data.total_practice_count} hint="Answers saved across practice activities." to="/question-bank" />
        <MetricCard icon={BookOpenCheck} label="Learning progress" value={`${Math.round(data.module_completion_percentage)}%`} hint="Completion across your published learning modules." to="/modules" />
        <MetricCard icon={Award} label="Completed evaluations" value={data.score_history.length} hint="Validated assessment and interview scores recorded." to="/testing" />
      </section>
      <section className="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-950">Practice activity</h2><p className="mt-1 text-sm text-slate-500">Questions answered over the last seven days</p></div><span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{data.weekly_activity.reduce((sum, item) => sum + item.questions, 0)} total</span></div>
          {data.weekly_activity.length ? <div className="mt-6 space-y-4">{data.weekly_activity.map((day, index) => <div key={`${day.day}-${index}`} className="grid grid-cols-[2.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm"><span className="text-slate-600">{day.day}</span><div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-600 transition-all" style={{ width: `${day.questions ? Math.max(4, (day.questions / maxDay) * 100) : 0}%` }} /></div><span className="text-right font-medium tabular-nums text-slate-700">{day.questions}</span></div>)}</div> : <p className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No practice activity has been recorded yet.</p>}
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-950">Topic performance</h2><p className="mt-1 text-sm text-slate-500">Results from evaluated answers · click a topic to practice</p></div><Target className="h-5 w-5 text-violet-700" /></div>
          {data.topic_performance.length ? (
            <div className="mt-4 divide-y divide-slate-100">
              {data.topic_performance.map((item) => (
                <Link
                  key={item.topic}
                  to={`/testing?topic=${encodeURIComponent(item.topic)}`}
                  className="group block rounded-lg px-2 py-3.5 -mx-2 transition-colors hover:bg-violet-50/50"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-medium text-slate-800 group-hover:text-violet-800 transition-colors flex items-center gap-1.5">
                      <span>{item.topic}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-violet-700" />
                    </p>
                    <strong className="shrink-0 text-sm tabular-nums text-slate-900">
                      {item.proficiency == null ? '—' : `${item.proficiency}%`}
                    </strong>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.max(0, Math.min(100, item.proficiency ?? 0))}%` }} />
                    </div>
                    <span className="text-xs text-slate-500">{item.total_questions} evaluated</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Topic scores appear after valid evaluations are available.</p>
          )}
        </article>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-5"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-700"><Activity className="h-5 w-5" /></span><div><h2 className="font-semibold text-slate-950">Score history</h2><p className="mt-1 text-sm text-slate-500">Click an assessment to open its full question-by-question report.</p></div></div>
        {data.score_history.length ? (
          <div className="mt-4 divide-y divide-slate-100">
            {[...data.score_history]
              .sort((a, b) => {
                const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
                const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
                return tb - ta;
              })
              .map((item, index) => {
              const label = item.title || item.type.replaceAll('_', ' ');
              const content = (
                <>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium capitalize text-slate-800">{label}</p>
                      {typeof item.passed === 'boolean' && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            item.passed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {item.passed ? 'Passed' : 'Not passed'}
                        </span>
                      )}
                    </div>
                    <time className="mt-0.5 block text-xs text-slate-500" dateTime={item.timestamp || undefined}>
                      {formatCompletedAt(item.timestamp, item.date)}
                    </time>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-bold tabular-nums text-emerald-800">
                      {item.score}%
                    </span>
                    {item.attempt_id && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700">
                        View report
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                </>
              );

              return item.attempt_id ? (
                <Link
                  key={`${item.timestamp ?? item.date}-${item.type}-${index}`}
                  to={`/testing?attemptId=${encodeURIComponent(item.attempt_id)}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-3 -mx-2 transition-colors hover:bg-violet-50/50"
                >
                  {content}
                </Link>
              ) : (
                <div
                  key={`${item.timestamp ?? item.date}-${item.type}-${index}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  {content}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No validated assessment or interview scores have been recorded yet.</p>
        )}
      </section>
    </>}
  </main>;
}
