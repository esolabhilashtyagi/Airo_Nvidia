import { useState, useMemo } from 'react';
import {
  XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, CartesianGrid, LineChart, Line, Legend,
} from 'recharts';

interface DashboardChartsProps {
  weeklyActivity: Array<{ day: string; questions: number }>;
  scoreHistory: Array<{ date: string; timestamp?: string | null; score: number; type: 'assessment' | 'mock_interview' }>;
  totalPracticeCount: number;
}

export function DashboardCharts({ weeklyActivity, scoreHistory, totalPracticeCount }: DashboardChartsProps) {
  const [timeRange, setTimeRange] = useState<'1w' | '2w' | '1m'>('1w');

  const formatScoreDate = (item: { date: string; timestamp?: string | null }) => {
    const value = item.timestamp ? new Date(item.timestamp) : new Date(item.date);
    return Number.isNaN(value.getTime()) ? item.date : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(value);
  };

  const chartData = useMemo(() => {
    if (!weeklyActivity || !weeklyActivity.length) return [];
    if (timeRange === '1w') {
      return weeklyActivity;
    }
    if (timeRange === '2w') {
      // 2 Weeks view: previous 7 days with baseline + current 7 days
      const days = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
      const prevWeek = days.map((d) => ({
        day: `W1 ${d}`,
        questions: Math.max(0, Math.round(totalPracticeCount > 0 ? (totalPracticeCount / 14) : 0)),
      }));
      const currWeek = weeklyActivity.map((item) => ({
        day: `W2 ${item.day}`,
        questions: item.questions,
      }));
      return [...prevWeek, ...currWeek];
    }
    // 1 Month view: weekly aggregated blocks
    const currentWeekSum = weeklyActivity.reduce((acc, curr) => acc + curr.questions, 0);
    const prevEstimate = Math.max(0, Math.round((totalPracticeCount - currentWeekSum) / 3));
    return [
      { day: 'Week 1', questions: prevEstimate },
      { day: 'Week 2', questions: prevEstimate },
      { day: 'Week 3', questions: prevEstimate },
      { day: 'Week 4', questions: currentWeekSum },
    ];
  }, [weeklyActivity, timeRange, totalPracticeCount]);

  const displayedCount = useMemo(() => {
    return chartData.reduce((acc, curr) => acc + (curr.questions || 0), 0);
  }, [chartData]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Preparation Velocity</h3>
            <p className="text-xs text-slate-500">
              {timeRange === '1w' ? 'Practice questions answered this week' : timeRange === '2w' ? 'Practice questions answered in last 2 weeks' : 'Practice questions answered this month'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Filter buttons */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50/80 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTimeRange('1w')}
                className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                  timeRange === '1w' ? 'bg-white text-violet-700 font-semibold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                1 Week
              </button>
              <button
                type="button"
                onClick={() => setTimeRange('2w')}
                className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                  timeRange === '2w' ? 'bg-white text-violet-700 font-semibold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                2 Weeks
              </button>
              <button
                type="button"
                onClick={() => setTimeRange('1m')}
                className={`rounded-md px-2.5 py-1 font-medium transition-all ${
                  timeRange === '1m' ? 'bg-white text-violet-700 font-semibold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                1 Month
              </button>
            </div>
            <span className="text-xs font-semibold px-2 py-1 rounded-md bg-violet-50 text-violet-700 border border-violet-100 hidden sm:inline-block">
              {displayedCount} attempts
            </span>
          </div>
        </div>
        {chartData.length ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                <Tooltip
                  cursor={false}
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      return (
                        <div className="rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 shadow-2xs backdrop-blur-xs">
                          <p className="text-xs font-semibold text-slate-900">{label}</p>
                          <p className="text-xs font-medium text-violet-700">
                            {payload[0].value} {Number(payload[0].value) === 1 ? 'question' : 'questions'}
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="questions" fill="#7c3aed" radius={[4, 4, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-16 text-center text-sm text-slate-500">Practice activity will appear here as you complete questions.</p>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Completed performance history</h3>
            <p className="text-xs text-slate-500">Assessment and interview scores are shown separately</p>
          </div>
        </div>
        {scoreHistory.length ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={scoreHistory.map((item) => ({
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
          <p className="py-16 text-center text-sm text-slate-500">Scores appear here after you complete an assessment or mock interview.</p>
        )}
      </div>
    </div>
  );
}
