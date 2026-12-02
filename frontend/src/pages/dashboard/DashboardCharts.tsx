import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, CartesianGrid, LineChart, Line, Legend,
} from 'recharts';
import { ChevronDown, BarChart3, TrendingUp } from 'lucide-react';

interface DashboardChartsProps {
  weeklyActivity: Array<{ day: string; questions: number }>;
  activity14d?: Array<{ day: string; date: string; questions: number }>;
  monthlyActivity?: Array<{ month: string; questions: number }>;
  scoreHistory: Array<{ date: string; timestamp?: string | null; score: number; type: 'assessment' | 'mock_interview' }>;
  totalPracticeCount: number;
}

type ViewMode = 'datewise_7' | 'datewise_14' | 'monthwise';
type HistoryViewMode = 'all' | 'datewise_7' | 'datewise_14' | 'monthwise';

export function DashboardCharts({ weeklyActivity, activity14d, monthlyActivity, scoreHistory }: DashboardChartsProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('datewise_7');
  const [historyViewMode, setHistoryViewMode] = useState<HistoryViewMode>('all');
  const [todayTimestamp] = useState(() => Date.now());

  const formatScoreDate = (item: { date: string; timestamp?: string | null }) => {
    const value = item.timestamp ? new Date(item.timestamp) : new Date(item.date);
    return Number.isNaN(value.getTime()) ? item.date : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(value);
  };

  const chartData = useMemo(() => {
    const today = new Date(todayTimestamp);

    if (viewMode === 'datewise_7') {
      // 7 Days Date-wise: past 7 days with exact calendar date formatting without skipping any date
      const result = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const dayShort = d.toLocaleDateString(undefined, { weekday: 'short' });
        const dateNum = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

        const matched = weeklyActivity && weeklyActivity.length >= 7
          ? weeklyActivity[weeklyActivity.length - 1 - i]
          : weeklyActivity?.find((w) => w.day === dayShort);

        result.push({
          day: `${dateNum} (${dayShort})`,
          axisLabel: `${dateNum}`,
          questions: matched?.questions ?? 0,
        });
      }
      return result;
    }

    if (viewMode === 'datewise_14') {
      if (activity14d && activity14d.length > 0) {
        return activity14d.map((item) => ({
          day: item.day,
          axisLabel: item.day,
          questions: item.questions ?? 0,
        }));
      }
      const result = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const dayShort = d.toLocaleDateString(undefined, { weekday: 'short' });
        const dateNum = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

        let questions = 0;
        if (i < 7) {
          const matched = weeklyActivity && weeklyActivity.length >= 7
            ? weeklyActivity[weeklyActivity.length - 1 - i]
            : weeklyActivity?.find((w) => w.day === dayShort);
          questions = matched?.questions ?? 0;
        }

        result.push({
          day: `${dateNum} (${dayShort})`,
          axisLabel: `${dateNum}`,
          questions,
        });
      }
      return result;
    }

    // Month-wise view: use real backend monthly buckets when present
    if (monthlyActivity && monthlyActivity.length > 0) {
      return monthlyActivity.map((m) => ({
        day: m.month,
        axisLabel: m.month,
        questions: m.questions ?? 0,
      }));
    }
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const monthLabel = d.toLocaleDateString(undefined, { month: 'short' });
      months.push({
        day: monthLabel,
        axisLabel: monthLabel,
        questions: 0,
      });
    }
    return months;
  }, [weeklyActivity, activity14d, monthlyActivity, viewMode, todayTimestamp]);

  const filteredScoreHistory = useMemo(() => {
    if (historyViewMode === 'all') return scoreHistory;
    const now = new Date(todayTimestamp);
    const daysLimit = historyViewMode === 'datewise_7' ? 7 : historyViewMode === 'datewise_14' ? 14 : 180;
    const cutoff = now.getTime() - daysLimit * 24 * 60 * 60 * 1000;
    return scoreHistory.filter((item) => {
      const dt = item.timestamp ? new Date(item.timestamp) : new Date(item.date);
      if (Number.isNaN(dt.getTime())) return true;
      return dt.getTime() >= cutoff;
    });
  }, [scoreHistory, historyViewMode, todayTimestamp]);

  const displayedCount = useMemo(() => {
    return chartData.reduce((acc, curr) => acc + (curr.questions || 0), 0);
  }, [chartData]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-[0_2px_16px_rgba(15,23,42,0.035)] flex flex-col justify-between min-h-[340px]">
        <div className="flex flex-col flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Weekly Preparation Velocity</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {viewMode === 'datewise_7'
                  ? 'Track your practice activity throughout the week.'
                  : viewMode === 'datewise_14'
                  ? 'Practice questions answered (Last 14 Days)'
                  : 'Monthly practice activity breakdown'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {displayedCount > 0 && (
                <div className="relative">
                  <select
                    aria-label="Filter velocity view"
                    value={viewMode}
                    onChange={(e) => setViewMode(e.target.value as ViewMode)}
                    className="appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pl-3 pr-8 text-xs font-semibold text-slate-700 shadow-2xs hover:border-violet-300 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 cursor-pointer"
                  >
                    <option value="datewise_7">Date-wise (7 Days)</option>
                    <option value="datewise_14">Date-wise (14 Days)</option>
                    <option value="monthwise">Month-wise (Monthly)</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                </div>
              )}
              <div className="text-right">
                <div className="text-2xl font-bold leading-none text-slate-900">{displayedCount}</div>
                <div className="text-[11px] font-medium text-slate-500 mt-1">Questions Answered</div>
              </div>
            </div>
          </div>
          {displayedCount > 0 && chartData.length ? (
            <div
              tabIndex={-1}
              style={{ outline: 'none' }}
              className="h-60 outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 select-none [&_*]:outline-none [&_*]:focus:outline-none [&_*]:focus-visible:outline-none [&_*]:focus:ring-0"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="axisLabel"
                    interval={0}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: viewMode === 'datewise_14' ? 9.5 : 11, fill: '#64748b' }}
                  />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip
                    cursor={false}
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        const fullTitle = payload[0].payload?.day || label;
                        return (
                          <div className="rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 shadow-2xs backdrop-blur-xs">
                            <p className="text-xs font-semibold text-slate-900">{fullTitle}</p>
                            <p className="text-xs font-medium text-violet-700">
                              {payload[0].value} {Number(payload[0].value) === 1 ? 'question' : 'questions'}
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar
                    dataKey="questions"
                    fill="#7c3aed"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={viewMode === 'datewise_14' ? 22 : 36}
                    minPointSize={3}
                    background={{ fill: '#f8fafc', radius: 4 }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4E9F8] text-[#8A36A7]">
                <BarChart3 className="h-5 w-5" />
              </div>
              <h4 className="mt-4 text-sm font-bold text-slate-900">No practice activity this week</h4>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500">
                Answer practice questions to see your daily activity here.
              </p>
              <Link
                to="/question-bank"
                className="mt-5 inline-flex items-center justify-center rounded-lg bg-[#8A36A7] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#752B8E]"
              >
                Browse Questions
              </Link>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-[0_2px_16px_rgba(15,23,42,0.035)] flex flex-col min-h-[340px]">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Performance History</h3>
            <p className="text-xs text-slate-500 mt-0.5">Track your assessment and mock interview performance.</p>
          </div>
          {filteredScoreHistory.length > 0 && (
            <div className="relative">
              <select
                aria-label="Filter performance history"
                value={historyViewMode}
                onChange={(e) => setHistoryViewMode(e.target.value as HistoryViewMode)}
                className="appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pl-3 pr-8 text-xs font-semibold text-slate-700 shadow-2xs hover:border-violet-300 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 cursor-pointer"
              >
                <option value="all">All time</option>
                <option value="datewise_7">Date-wise (7 Days)</option>
                <option value="datewise_14">Date-wise (14 Days)</option>
                <option value="monthwise">Month-wise (6 Months)</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            </div>
          )}
        </div>
        {filteredScoreHistory.length === 1 && (
          <p className="mb-2 text-xs text-slate-500">1 completed session recorded — complete another to see your trend.</p>
        )}
        {filteredScoreHistory.length ? (
          <div
            tabIndex={-1}
            style={{ outline: 'none' }}
            className="h-64 outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 select-none [&_*]:outline-none [&_*]:focus:outline-none [&_*]:focus-visible:outline-none [&_*]:focus:ring-0"
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={filteredScoreHistory.map((item) => ({
                  date: formatScoreDate(item),
                  assessment_score: item.type === 'assessment' ? item.score : null,
                  interview_score: item.type === 'mock_interview' ? item.score : null,
                }))}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value, name) => [`${value}%`, name === 'interview_score' ? 'Mock interview' : 'Assessment']}
                  labelFormatter={(label) => `Completed ${label}`}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    color: '#0f172a',
                    fontSize: '12px',
                    boxShadow: 'none',
                  }}
                />
                <Legend
                  wrapperStyle={{ paddingTop: '16px' }}
                  formatter={(name) => (
                    <span className="mx-6 inline-block text-xs font-semibold text-slate-700">
                      {name === 'interview_score' ? 'Mock interview' : 'Assessment'}
                    </span>
                  )}
                />
                <Line connectNulls type="monotone" dataKey="assessment_score" name="assessment_score" stroke="#6d28d9" strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />
                <Line connectNulls type="monotone" dataKey="interview_score" name="interview_score" stroke="#0f766e" strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <TrendingUp className="h-5 w-5" />
            </div>
            <h4 className="mt-4 text-sm font-bold text-slate-900">No Performance Data Yet</h4>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500">
              Complete your first assessment to start tracking your performance trends.
            </p>
            <Link
              to="/testing"
              className="mt-5 inline-flex items-center justify-center rounded-lg bg-[#8A36A7] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#752B8E]"
            >
              Start Assessment
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
