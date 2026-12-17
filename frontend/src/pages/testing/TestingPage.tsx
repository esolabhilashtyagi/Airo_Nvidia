import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock3, Flag, History, MinusCircle, Play, Send, XCircle } from 'lucide-react';
import { industriesApi } from '../../api/candidates';
import { testingApi } from '../../api/services';
import { useAuth } from '../../context/AuthContext';
import { assessmentSessionKey } from './assessmentSessionKey';
import { RequiredLabel } from '../../components/common/RequiredMark';
import { isWholeNumberInRange, normalizeWholeNumberInput } from './wholeNumberInput';
import { getDynamicInterviewRounds, getDynamicSubjectSuggestions, getExtraTopicSuggestions, getIndustryRoleOptions } from '../../utils/roleCatalog';
import type { AssessmentAttempt, AssessmentResult, Industry, Question } from '../../types';

type ActiveAttempt = Awaited<ReturnType<typeof testingApi.startAssessment>>;
type SavedAnswer = { selected_options: string[]; text_response: string; is_marked_for_review: boolean };
function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}

type ReviewStatusCategory = 'correct' | 'incorrect' | 'unanswered';
function getFeedbackCategory(item: AssessmentResult['question_feedback'][number]): ReviewStatusCategory {
  if (item.status === 'unanswered') return 'unanswered';
  if (item.feedback === 'Correct objective answer.') return 'correct';
  if (item.feedback === 'Incorrect objective answer.') return 'incorrect';
  if (item.status === 'evaluated' && item.marks_awarded !== null && item.max_marks > 0) {
    return item.marks_awarded >= item.max_marks * 0.6 ? 'correct' : 'incorrect';
  }
  return 'unanswered';
}

const STANDARD_ROUNDS = ['Technical', 'System Design', 'Coding / DSA', 'Behavioral', 'HR', 'Managerial'];

export function TestingPage() {
  const [searchParams] = useSearchParams();
  const requestedAssessmentId = searchParams.get('assessmentId');
  const requestedAttemptId = searchParams.get('attemptId');
  const requestedTopic = searchParams.get('topic') ?? '';
  const { user, profile } = useAuth();
  const userSessionKey = user?.id ? assessmentSessionKey(user.id) : null;
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [history, setHistory] = useState<AssessmentAttempt[]>([]);
  const [industryId, setIndustryId] = useState('');
  const [roleId, setRoleId] = useState('');
  const [roleKey, setRoleKey] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState(() => requestedTopic);
  const [topicSuggestions, setTopicSuggestions] = useState<Awaited<ReturnType<typeof testingApi.suggestTopics>>['suggestions']>([]);
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [roundChoice, setRoundChoice] = useState('');
  const [customRound, setCustomRound] = useState('');
  const [number, setNumber] = useState('10');
  const [duration, setDuration] = useState(20);
  const [marks, setMarks] = useState('10');
  const [negativeMarks, setNegativeMarks] = useState('0');
  const [assessmentId, setAssessmentId] = useState('');
  const [aiGeneratedQuestionCount, setAiGeneratedQuestionCount] = useState(0);
  const [active, setActive] = useState<ActiveAttempt | null>(null);
  const [attemptId, setAttemptId] = useState('');
  const [answers, setAnswers] = useState<Record<string, SavedAnswer>>({});
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | ReviewStatusCategory>('all');
  const [expandedAnswers, setExpandedAnswers] = useState<Record<string, boolean>>({});
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const submitRef = useRef<((automatic?: boolean) => Promise<void>) | null>(null);

  const refreshHistory = useCallback(async () => {
    setHistory(await testingApi.getHistory());
  }, []);

  const loadAttempt = useCallback(async (id: string) => {
    const resumed = await testingApi.startAssessment(id);
    setAssessmentId(id);
    setActive(resumed);
    setAiGeneratedQuestionCount(resumed.questions.filter((question) => question.source_provenance === 'ai_generated').length);
    setAttemptId(resumed.attempt_id);
    setIndex(0);
    setRemaining(Math.max(0, Math.floor((new Date(resumed.ends_at).getTime() - Date.now()) / 1000)));
    setAnswers(Object.fromEntries(resumed.saved_answers.map((answer) => [answer.question_id, {
      selected_options: answer.selected_options,
      text_response: answer.text_response ?? '',
      is_marked_for_review: answer.is_marked_for_review,
    }])));
    setResult(null);
  }, []);

  useEffect(() => {
    let mounted = true;
    void Promise.all([industriesApi.listIndustries(), testingApi.getHistory()]).then(async ([items, previous]) => {
      if (!mounted) return;
      setIndustries(items);
      setHistory(previous);
      if (requestedAttemptId) {
        setResult(await testingApi.getResult(requestedAttemptId));
        return;
      }
      const storedAssessment = requestedAssessmentId || (userSessionKey ? localStorage.getItem(userSessionKey) : null);
      if (requestedAssessmentId && userSessionKey) localStorage.setItem(userSessionKey, requestedAssessmentId);
      if (storedAssessment) await loadAttempt(storedAssessment);
    }).catch((caught) => {
      if (mounted) setError(caught instanceof Error ? caught.message : 'Testing data could not be loaded.');
    }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [loadAttempt, userSessionKey, requestedAssessmentId, requestedAttemptId]);

  const selectedIndustry = industries.find((item) => item.id === industryId);
  const industryRoleOptions = getIndustryRoleOptions(selectedIndustry?.name, selectedIndustry?.job_roles ?? []);
  const selectedRoleTitle = industryRoleOptions.find((opt) => opt.key === (roleKey || roleId))?.title ?? '';

  useEffect(() => {
    if (!requestedTopic || industries.length === 0) return;
    if (!industryId) {
      const matchedInd =
        industries.find((ind) => ind.id === profile?.industry_id) ??
        industries[0];
      if (matchedInd) {
        setIndustryId(matchedInd.id);
        if (!roleId) {
          const targetRoleLow = (profile?.target_role ?? '').trim().toLowerCase();
          const matchedRole = matchedInd.job_roles.find((r) => r.title.toLowerCase() === targetRoleLow) ?? matchedInd.job_roles[0];
          if (matchedRole) setRoleId(matchedRole.id);
        }
      }
    }
    if (!subject) setSubject('Core Domain Fundamentals');
    if (!difficulty) setDifficulty('intermediate');
    if (!roundChoice) setRoundChoice('Technical');
  }, [requestedTopic, industries, profile, industryId, roleId, subject, difficulty, roundChoice]);

  useEffect(() => {
    if (!industryId || subject.trim().length < 2 || active || result) {
      return;
    }
    let current = true;
    const timer = window.setTimeout(() => {
      setSuggestionsLoading(true);
      void testingApi.suggestTopics(subject.trim(), selectedIndustry?.name, selectedRoleTitle).then((response) => {
        if (!current) return;
        setTopicSuggestions(response.suggestions);
      }).catch(() => {
        if (current) setTopicSuggestions([]);
      }).finally(() => { if (current) setSuggestionsLoading(false); });
    }, 350);
    return () => { current = false; window.clearTimeout(timer); };
  }, [industryId, selectedIndustry?.name, selectedRoleTitle, subject, active, result]);

  useEffect(() => {
    if (!active || !attemptId || result) return;
    const current = active.questions[index];
    const value = current ? answers[current.id] : null;
    if (!current || !value) return;
    const timer = window.setTimeout(() => {
      setSaving(true);
      void testingApi.saveAnswer(attemptId, {
        question_id: current.id,
        selected_options: value.selected_options,
        text_response: value.text_response || null,
        is_marked_for_review: value.is_marked_for_review,
      }).then((saved) => {
        if (saved?.expired) void submitRef.current?.(true);
        else setStatusMessage('Answer saved');
      }).catch((caught) => setError(caught instanceof Error ? caught.message : 'Answer could not be saved.')).finally(() => setSaving(false));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [active, answers, attemptId, index, result]);

  const submit = useCallback(async (automatic = false) => {
    if (!attemptId || result) return;
    setError('');
    setSaving(true);
    try {
      const submitted = await testingApi.submitAssessment(attemptId);
      setResult(submitted);
      setActive(null);
      if (userSessionKey) localStorage.removeItem(userSessionKey);
      setConfirmSubmit(false);
      setStatusMessage(automatic ? 'Time expired. Your responses were submitted.' : 'Assessment submitted.');
      await refreshHistory();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Submission failed. Your saved responses remain available.');
    } finally {
      setSaving(false);
    }
  }, [attemptId, refreshHistory, result, userSessionKey]);
  useEffect(() => { submitRef.current = submit; }, [submit]);

  useEffect(() => {
    if (!active || result) return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.floor((new Date(active.ends_at).getTime() - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) void submit(true);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active, result, submit]);

  const effectiveRound = roundChoice === '__other__' ? customRound.trim() : roundChoice.trim();

  async function configure() {
    setError('');
    if (!isWholeNumberInRange(number, 1, 50)) {
      setError('Enter the whole-number question count you want (1 to 50).');
      return;
    }
    if (!isWholeNumberInRange(marks, 1, 100)) {
      setError('Enter whole marks per question from 1 to 100.');
      return;
    }
    if (!isWholeNumberInRange(negativeMarks, 0, 100)) {
      setError('Enter whole negative marks from 0 to 100.');
      return;
    }
    try {
      setConfiguring(true);
      const isUuid = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
      const fallbackRoleId = selectedIndustry?.job_roles[0]?.id ?? null;
      const configured = await testingApi.configure({
        industry_id: industryId,
        job_role_id: roleId && isUuid(roleId) ? roleId : fallbackRoleId,
        subject: subject || null,
        topic: topic || null,
        difficulty: difficulty || null,
        interview_round: effectiveRound || null,
        num_questions: Number(number),
        duration_minutes: duration,
        marks_per_question: Number(marks),
        negative_marking_points: Number(negativeMarks),
        randomize_questions: true,
      });
      setAssessmentId(configured.id);
      setAiGeneratedQuestionCount(configured.ai_generated_question_count ?? 0);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No assessment could be configured for these filters.');
    } finally {
      setConfiguring(false);
    }
  }

  async function begin() {
    if (!assessmentId) return;
    setError('');
    try {
      if (!userSessionKey) throw new Error('Your account session is not ready. Please sign in again.');
      localStorage.setItem(userSessionKey, assessmentId);
      await loadAttempt(assessmentId);
    } catch (caught) {
      if (userSessionKey) localStorage.removeItem(userSessionKey);
      setError(caught instanceof Error ? caught.message : 'Assessment could not be started.');
    }
  }

  function updateAnswer(question: Question, update: Partial<SavedAnswer>) {
    setAnswers((current) => ({
      ...current,
      [question.id]: {
        selected_options: update.selected_options ?? current[question.id]?.selected_options ?? [],
        text_response: update.text_response ?? current[question.id]?.text_response ?? '',
        is_marked_for_review: update.is_marked_for_review ?? current[question.id]?.is_marked_for_review ?? false,
      },
    }));
  }

  async function openResult(id: string) {
    setError('');
    try {
      setResult(await testingApi.getResult(id));
      setAttemptId(id);
      setActive(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Result is not available yet.');
    }
  }

  if (loading) return <div className="rounded-xl border bg-white p-8 text-slate-600">Loading assessment workspace…</div>;

  const currentQuestion = active?.questions[index];
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] ?? { selected_options: [], text_response: '', is_marked_for_review: false } : null;
  const hasIndustryAndRole = Boolean(industryId && (roleKey || roleId));
  const baseSubjectSuggestions = hasIndustryAndRole
    ? getDynamicSubjectSuggestions(
        selectedIndustry?.name,
        selectedRoleTitle,
        selectedIndustry?.categories ?? [],
        [],
      )
    : [];
  const dynamicSubjectSuggestions = hasIndustryAndRole
    ? [
        ...baseSubjectSuggestions,
        ...customSubjects.filter(
          (custom) => !baseSubjectSuggestions.some((base) => base.toLowerCase() === custom.toLowerCase()),
        ),
      ]
    : [];
  const trimmedSubject = subject.trim();
  const canAddCustomSubject =
    hasIndustryAndRole &&
    trimmedSubject.length >= 2 &&
    !dynamicSubjectSuggestions.some((subj) => subj.toLowerCase() === trimmedSubject.toLowerCase());
  const mergedTopicSuggestions = (() => {
    if (!industryId || subject.trim().length < 2 || active || result) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of [...topicSuggestions.map((t) => t.topic), ...getExtraTopicSuggestions(subject)]) {
      const clean = (item || '').trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
    return out.slice(0, 9);
  })();
  const profileRounds = getDynamicInterviewRounds(
    selectedIndustry?.name,
    selectedRoleTitle || profile?.target_role || '',
    (profile?.target_companies ?? []).flatMap((company) =>
      Array.isArray((company as { interview_stages?: string[] }).interview_stages)
        ? (company as { interview_stages?: string[] }).interview_stages ?? []
        : []
    ),
  );

  const missingFields: string[] = [];
  if (!industryId) missingFields.push('Industry');
  if (!roleId) missingFields.push('Job role');
  if (!subject.trim()) missingFields.push('Subject');
  if (!topic.trim()) missingFields.push('Topic');
  if (!difficulty) missingFields.push('Difficulty');
  if (!effectiveRound) missingFields.push('Interview round');
  if (!isWholeNumberInRange(number, 1, 50)) missingFields.push('Questions (1–50)');
  if (!isWholeNumberInRange(marks, 1, 100)) missingFields.push('Marks/Q (1–100)');
  if (!isWholeNumberInRange(negativeMarks, 0, 100)) missingFields.push('Negative marks (0–100)');

  const validQuestionCount = isWholeNumberInRange(number, 1, 50) ? Number(number) : 0;
  const validMarks = isWholeNumberInRange(marks, 1, 100) ? Number(marks) : 0;
  const validNegMarks = isWholeNumberInRange(negativeMarks, 0, 100) ? Number(negativeMarks) : 0;
  const totalMarks = validQuestionCount * validMarks;
  const minsPerQuestion = validQuestionCount > 0 ? duration / validQuestionCount : 0;
  const tightPace = validQuestionCount > 0 && minsPerQuestion < 1;

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <header className="w-fit max-w-full rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-5 text-slate-900 sm:px-8 sm:py-5">
        <h1 className="text-3xl font-bold text-slate-950">Practice under real time limits</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Configure a timed, scored assessment with answer review after submission. Mock interviews are conversational role-play with follow-up questions and coaching.
        </p>
      </header>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {result ? (() => {
        const indexedFeedback = result.question_feedback.map((item, originalIndex) => ({
          item,
          originalIndex,
          category: getFeedbackCategory(item),
        }));
        const filteredFeedback =
          reviewFilter === 'all'
            ? indexedFeedback
            : indexedFeedback.filter((entry) => entry.category === reviewFilter);

        return (
          <article className="rounded-xl border bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase text-violet-700">Assessment report · {result.evaluation_status}</p>
                <h2 className="mt-1 text-2xl font-bold">{result.percentage === null ? 'Partial evaluation' : `${result.percentage}%`}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {result.percentage === null
                    ? `Known marks: ${result.total_score}/${result.max_score}. Unknown answers were not scored.`
                    : `${result.total_score}/${result.max_score} marks · ${result.passed ? 'Passed' : 'Not passed'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setResult(null); setReviewFilter('all'); setExpandedAnswers({}); }}
                className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-slate-50 transition-colors"
              >
                Back to testing
              </button>
            </div>

            {result.recommendations && (
              <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">{result.recommendations}</p>
            )}

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                aria-pressed={reviewFilter === 'correct'}
                onClick={() => setReviewFilter((prev) => (prev === 'correct' ? 'all' : 'correct'))}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  reviewFilter === 'correct'
                    ? 'border-emerald-500 bg-emerald-100/70 ring-2 ring-emerald-500/30 shadow-sm'
                    : 'border-emerald-200/70 bg-emerald-50 hover:bg-emerald-100/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-lg text-emerald-900">{result.correct_count}</strong>
                  <span className="text-[11px] font-medium text-emerald-700">
                    {reviewFilter === 'correct' ? 'Filtered ✓' : 'Click to filter'}
                  </span>
                </div>
                <p className="text-xs font-medium text-emerald-800">Correct</p>
              </button>

              <button
                type="button"
                aria-pressed={reviewFilter === 'incorrect'}
                onClick={() => setReviewFilter((prev) => (prev === 'incorrect' ? 'all' : 'incorrect'))}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  reviewFilter === 'incorrect'
                    ? 'border-rose-500 bg-rose-100/70 ring-2 ring-rose-500/30 shadow-sm'
                    : 'border-rose-200/70 bg-rose-50 hover:bg-rose-100/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-lg text-rose-900">{result.incorrect_count}</strong>
                  <span className="text-[11px] font-medium text-rose-700">
                    {reviewFilter === 'incorrect' ? 'Filtered ✓' : 'Click to filter'}
                  </span>
                </div>
                <p className="text-xs font-medium text-rose-800">Incorrect</p>
              </button>

              <button
                type="button"
                aria-pressed={reviewFilter === 'unanswered'}
                onClick={() => setReviewFilter((prev) => (prev === 'unanswered' ? 'all' : 'unanswered'))}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  reviewFilter === 'unanswered'
                    ? 'border-slate-500 bg-slate-200/70 ring-2 ring-slate-400/40 shadow-sm'
                    : 'border-slate-200 bg-slate-100 hover:bg-slate-200/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-lg text-slate-900">{result.unanswered_count}</strong>
                  <span className="text-[11px] font-medium text-slate-600">
                    {reviewFilter === 'unanswered' ? 'Filtered ✓' : 'Click to filter'}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-700">Unanswered</p>
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-slate-900">Question review</h3>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {filteredFeedback.length} of {result.question_feedback.length}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {filteredFeedback.length > 0 && (() => {
                  const allVisibleExpanded = filteredFeedback.every(({ item }) => Boolean(expandedAnswers[item.question_id]));
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedAnswers((prev) => {
                          const next = { ...prev };
                          for (const { item } of filteredFeedback) {
                            next[item.question_id] = !allVisibleExpanded;
                          }
                          return next;
                        });
                      }}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      {allVisibleExpanded ? 'Hide all answers' : 'Show all answers'}
                    </button>
                  );
                })()}
                {reviewFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setReviewFilter('all')}
                    className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-[#8A36A7] hover:bg-violet-100 transition-colors"
                  >
                    Show all ({result.question_feedback.length})
                  </button>
                )}
              </div>
            </div>

            {filteredFeedback.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center text-sm text-slate-600">
                No questions in the <strong>{reviewFilter}</strong> category.{' '}
                <button
                  type="button"
                  onClick={() => setReviewFilter('all')}
                  className="font-semibold text-[#8A36A7] underline"
                >
                  Show all questions
                </button>
              </div>
            ) : (
              <ol className="mt-3 space-y-4">
                {filteredFeedback.map(({ item, originalIndex, category }) => {
                  const isCorrect = category === 'correct';
                  const isIncorrect = category === 'incorrect';
                  const isExpanded = Boolean(expandedAnswers[item.question_id]);
                  const selectedIds = Array.isArray(item.candidate_answer)
                    ? item.candidate_answer.map((v) => String(v).trim().toUpperCase())
                    : [];
                  const optionMap = new Map(
                    (item.options ?? []).map((opt) => [opt.id.trim().toUpperCase(), opt]),
                  );
                  const candidateAnswerDisplay = Array.isArray(item.candidate_answer)
                    ? item.candidate_answer
                        .map((id) => {
                          const opt = optionMap.get(String(id).trim().toUpperCase());
                          return opt ? `${opt.id}. ${opt.text}` : String(id);
                        })
                        .join(' | ')
                    : (item.candidate_answer ?? '').trim();

                  return (
                    <li
                      key={item.question_id}
                      className={`rounded-xl border p-4 sm:p-5 transition-colors ${
                        isCorrect
                          ? 'border-emerald-200/90 bg-emerald-50/20'
                          : isIncorrect
                            ? 'border-rose-200/90 bg-rose-50/20'
                            : 'border-slate-200 bg-slate-50/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Question {originalIndex + 1} · {item.topic}
                          </span>
                          {isCorrect ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Correct
                            </span>
                          ) : isIncorrect ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                              <XCircle className="h-3.5 w-3.5" />
                              Incorrect
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              <MinusCircle className="h-3.5 w-3.5" />
                              Unanswered
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          {item.marks_awarded !== null && (
                            <span className="rounded-md bg-white/90 px-2 py-0.5 font-semibold text-slate-700 border border-slate-200/80">
                              {item.marks_awarded}/{item.max_marks} marks
                            </span>
                          )}
                          <span>{item.status} · {item.provenance ?? 'none'}</span>
                        </div>
                      </div>

                      {item.question_text && (
                        <p className="mt-3 text-sm sm:text-base font-semibold leading-relaxed text-slate-900">
                          {item.question_text}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedAnswers((prev) => ({
                              ...prev,
                              [item.question_id]: !prev[item.question_id],
                            }))
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#8A36A7] hover:bg-violet-50 transition-colors cursor-pointer"
                        >
                          {isExpanded ? (
                            <>
                              Hide answer
                              <ChevronUp className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              Show answer
                              <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="mt-3.5 space-y-3 border-t border-slate-200/80 pt-3.5">
                          {item.options && item.options.length > 0 && (
                            <div className="space-y-1.5">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 block">
                                Options
                              </span>
                              <ul className="space-y-1.5">
                                {item.options.map((opt) => {
                                  const optKey = opt.id.trim().toUpperCase();
                                  const isSelected = selectedIds.includes(optKey);
                                  const isRightOpt = Boolean(opt.is_correct);
                                  return (
                                    <li
                                      key={opt.id}
                                      className={`flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${
                                        isRightOpt
                                          ? 'border-emerald-300 bg-emerald-50/80 text-emerald-950 font-medium'
                                          : isSelected
                                            ? 'border-rose-300 bg-rose-50/80 text-rose-950 font-medium'
                                            : 'border-slate-200 bg-white text-slate-700'
                                      }`}
                                    >
                                      <span>
                                        <strong className="mr-2">{opt.id}.</strong>
                                        {opt.text}
                                      </span>
                                      <span className="shrink-0 flex items-center gap-1.5 text-[11px] font-semibold">
                                        {isSelected && (
                                          <span
                                            className={`rounded-full px-2 py-0.5 ${
                                              isRightOpt
                                                ? 'bg-emerald-200/80 text-emerald-900'
                                                : 'bg-rose-200/80 text-rose-900'
                                            }`}
                                          >
                                            Your choice
                                          </span>
                                        )}
                                        {isRightOpt && (
                                          <span className="rounded-full bg-emerald-200/80 px-2 py-0.5 text-emerald-900">
                                            Correct
                                          </span>
                                        )}
                                      </span>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          )}

                          {item.feedback && item.feedback !== 'Correct objective answer.' && item.feedback !== 'Incorrect objective answer.' && (
                            <p className="text-sm text-slate-700">{item.feedback}</p>
                          )}

                          {item.missing_concepts?.length ? (
                            <p className="text-xs sm:text-sm text-purple-800 bg-purple-50/70 border border-purple-200/70 rounded-lg px-3 py-2">
                              <strong>Areas to address:</strong> {item.missing_concepts.join(', ')}
                            </p>
                          ) : null}

                          {(!item.options || item.options.length === 0) && (
                            <div className="grid gap-2.5 sm:grid-cols-2">
                              <div
                                className={`rounded-lg border px-3.5 py-2.5 text-sm ${
                                  !candidateAnswerDisplay
                                    ? 'border-slate-200 bg-slate-50 text-slate-600'
                                    : isCorrect
                                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                                      : 'border-rose-200 bg-rose-50/70 text-rose-950'
                                }`}
                              >
                                <span className="text-[11px] font-semibold uppercase tracking-wide opacity-80 block">
                                  Your answer
                                </span>
                                <p className="mt-0.5 font-medium">
                                  {candidateAnswerDisplay || 'No answer submitted'}
                                </p>
                              </div>

                              {item.expected_answer && (
                                <div className="rounded-lg border border-emerald-200/90 bg-emerald-50/60 px-3.5 py-2.5 text-sm text-emerald-950">
                                  <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 block">
                                    Correct answer
                                  </span>
                                  <p className="mt-0.5 font-medium">{item.expected_answer}</p>
                                </div>
                              )}
                            </div>
                          )}

                          {item.explanation && (
                            <div className="rounded-lg border border-slate-200/90 bg-white px-3.5 py-2.5 text-sm text-slate-700 leading-relaxed">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 block">
                                Explanation
                              </span>
                              <p className="mt-1">{item.explanation}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </article>
        );
      })() : active && currentQuestion && currentAnswer ? <article className="mx-auto max-w-4xl rounded-xl border bg-white p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4"><div><p className="text-xs font-semibold uppercase text-violet-700">{active.title}</p><p className="mt-1 text-sm text-slate-500">Question {index + 1} of {active.questions.length} · {Object.keys(answers).filter((id) => answers[id].selected_options.length || answers[id].text_response.trim()).length} answered</p></div><div className={`flex items-center gap-2 rounded-lg px-3 py-2 font-mono text-lg font-bold ${remaining < 60 ? 'bg-red-50 text-red-700' : 'bg-indigo-50 text-indigo-800'}`}><Clock3 className="h-4 w-4" />{formatTime(remaining)}</div></div>
        <div className="mt-6 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-indigo-600 transition-all" style={{ width: `${((index + 1) / active.questions.length) * 100}%` }} /></div>
        <div className="mt-6 flex items-start justify-between gap-3"><h2 className="text-xl font-semibold leading-8 text-slate-900">{currentQuestion.question_text}</h2><button aria-label={currentAnswer.is_marked_for_review ? 'Remove review flag' : 'Mark for review'} onClick={() => updateAnswer(currentQuestion, { is_marked_for_review: !currentAnswer.is_marked_for_review })} className={`rounded-lg p-2 ${currentAnswer.is_marked_for_review ? 'bg-purple-100 text-purple-800' : 'text-slate-500 hover:bg-slate-100'}`}><Flag className="h-4 w-4" /></button></div>
        {active.questions.some((question) => question.source_provenance === 'ai_generated') && <p role="status" className="mt-4 rounded-xl border border-violet-200 bg-violet-50/70 p-3 text-sm text-violet-950">Tailored AI Practice: Includes AI-generated questions customized to your selected topic and difficulty.</p>}
        <div className="mt-2 flex gap-2 text-xs text-slate-500"><span>{currentQuestion.difficulty}</span><span>·</span><span>{currentQuestion.question_type.replaceAll('_', ' ')}</span><span>·</span><span>{saving ? 'Saving…' : statusMessage || 'Autosave enabled'}</span></div>
        {currentQuestion.options.length ? <fieldset className="mt-6 space-y-2"><legend className="mb-2 text-sm font-medium">Select {currentQuestion.question_type === 'mcq_multiple' ? 'all that apply' : 'one answer'}</legend>{currentQuestion.options.map((option) => { const checked = currentAnswer.selected_options.includes(option.id); return <label key={option.id} className={`flex cursor-pointer gap-3 rounded-lg border p-4 text-sm ${checked ? 'border-indigo-500 bg-indigo-50' : 'hover:bg-slate-50'}`}><input type={currentQuestion.question_type === 'mcq_multiple' ? 'checkbox' : 'radio'} checked={checked} onChange={() => updateAnswer(currentQuestion, { selected_options: currentQuestion.question_type === 'mcq_multiple' ? checked ? currentAnswer.selected_options.filter((id) => id !== option.id) : [...currentAnswer.selected_options, option.id] : [option.id], text_response: '' })} />{option.text}</label>; })}</fieldset> : <label className="mt-6 block text-sm font-medium">Your response<textarea aria-label="Assessment answer" rows={8} maxLength={20000} value={currentAnswer.text_response} onChange={(event) => updateAnswer(currentQuestion, { text_response: event.target.value, selected_options: [] })} className="mt-2 w-full rounded-lg border p-3 text-sm" placeholder={currentQuestion.question_type === 'coding' ? 'Paste your code. Secure execution may be unavailable.' : 'Write your answer…'} /></label>}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-4"><button onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index === 0} className="inline-flex items-center gap-1 rounded-lg border px-4 py-2 text-sm disabled:opacity-40"><ChevronLeft className="h-4 w-4" />Previous</button><div className="flex flex-wrap gap-2"><button onClick={() => setIndex((value) => Math.min(active.questions.length - 1, value + 1))} disabled={index >= active.questions.length - 1} className="inline-flex items-center gap-1 rounded-lg border px-4 py-2 text-sm disabled:opacity-40">Next<ChevronRight className="h-4 w-4" /></button><button onClick={() => setConfirmSubmit(true)} className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white"><Send className="h-4 w-4" />Submit</button></div></div>
        <div className="mt-4 flex flex-wrap gap-2">{active.questions.map((question, questionIndex) => <button key={question.id} onClick={() => setIndex(questionIndex)} aria-label={`Go to question ${questionIndex + 1}`} className={`h-9 w-9 rounded-lg border text-xs font-semibold ${questionIndex === index ? 'border-violet-700 bg-violet-700 text-white' : answers[question.id]?.is_marked_for_review ? 'border-purple-400 bg-purple-50 text-purple-800' : 'bg-white text-slate-700'}`}>{questionIndex + 1}</button>)}</div>
        {confirmSubmit && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-500/20 p-4 backdrop-blur-[1px]"><div role="dialog" aria-modal="true" aria-labelledby="submit-title" className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"><h2 id="submit-title" className="text-lg font-semibold">Submit assessment?</h2><p className="mt-2 text-sm text-slate-600">You have answered {Object.values(answers).filter((answer) => answer.selected_options.length || answer.text_response.trim()).length} of {active.questions.length} questions. Saved responses will be evaluated and the attempt will close.</p><div className="mt-5 flex justify-end gap-2"><button onClick={() => setConfirmSubmit(false)} className="rounded-lg border px-4 py-2 text-sm">Continue test</button><button onClick={() => void submit()} disabled={saving} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800">Submit now</button></div></div></div>}
      </article> : assessmentId ? <article className="mx-auto max-w-4xl rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-8"><p className="text-xs font-semibold uppercase text-[#8A36A7]">Instructions</p><h2 className="mt-2 text-xl font-bold">Your assessment is ready</h2>{aiGeneratedQuestionCount > 0 && <p role="status" className="mt-3 rounded-xl border border-violet-200 bg-violet-50/70 p-3 text-sm text-violet-950">Includes {aiGeneratedQuestionCount} AI-tailored practice question(s) customized for your selected topic and difficulty.</p>}<ul className="mt-4 list-inside list-disc space-y-2 text-sm text-slate-700"><li>Your assessment timer is tracked on the server—if you refresh the page, your saved progress will resume automatically.</li><li>Your answers autosave as you go, and objective questions are scored automatically on submission.</li><li>Subjective and coding responses are evaluated by AI; if the evaluator is temporarily unavailable, your answers are safely preserved.</li><li>Answer keys and detailed explanations appear right after final submission.</li></ul><button onClick={() => void begin()} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#8A36A7] px-5 py-2.5 font-semibold text-white hover:bg-[#752b91] transition-colors"><Play className="h-4 w-4" />Start timed assessment</button></article> : <div className="mx-auto max-w-7xl grid gap-6 lg:grid-cols-12 items-start">
        <article className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-7 lg:col-span-7">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">Configure your assessment</h2>
          <p className="mt-1 text-xs text-slate-500">
            Published Question Bank content is used first; if matching questions are insufficient, practice questions are generated.
          </p>
          <form onSubmit={(event) => { event.preventDefault(); void configure(); }} className="mt-5 space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">
                <RequiredLabel>Industry</RequiredLabel>
                <div className="relative mt-1">
                  <select
                    required
                    value={industryId}
                    onChange={(event) => { setIndustryId(event.target.value); setRoleId(''); setRoleKey(''); }}
                    className="block w-full appearance-none rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-xs sm:text-sm text-slate-900 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 cursor-pointer transition-all"
                  >
                    <option value="">Choose industry</option>
                    {industries.map((industry) => <option key={industry.id} value={industry.id}>{industry.name}</option>)}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                </div>
              </label>
              <label className="text-xs font-semibold text-slate-700">
                <RequiredLabel>Job role</RequiredLabel>
                <div className="relative mt-1">
                  <select
                    required
                    value={roleKey || roleId}
                    onChange={(event) => {
                      const nextKey = event.target.value;
                      setRoleKey(nextKey);
                      const matched = industryRoleOptions.find((opt) => opt.key === nextKey);
                      setRoleId(matched?.id ?? nextKey);
                    }}
                    className="block w-full appearance-none rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#8A36A7] focus:ring-2 focus:ring-[#8A36A7]/20 cursor-pointer transition-all"
                  >
                    <option value="">Choose a role</option>
                    {industryRoleOptions.map((opt) => <option key={opt.key} value={opt.key}>{opt.title}</option>)}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                </div>
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 items-start">
              <label className="text-xs font-semibold text-slate-700">
                <RequiredLabel>Subject</RequiredLabel>
                <input
                  required
                  value={subject}
                  onChange={(event) => { setSubject(event.target.value); setTopic(''); }}
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3.5 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#8A36A7] focus:ring-2 focus:ring-[#8A36A7]/20 transition-all placeholder:text-slate-400"
                  placeholder="e.g. System Design"
                />
                {hasIndustryAndRole && !active && !result && (dynamicSubjectSuggestions.length > 0 || canAddCustomSubject) && (
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {dynamicSubjectSuggestions.map((subj) => (
                      <button
                        type="button"
                        key={subj}
                        onClick={() => { setSubject(subj); setTopic(''); }}
                        className={`inline-flex rounded-full border px-3 py-1 text-[11px] leading-tight transition ${
                          subject.trim().toLowerCase() === subj.toLowerCase()
                            ? 'border-[#8A36A7] bg-[#8A36A7] text-white font-semibold'
                            : 'border-violet-200 bg-violet-50/80 text-[#8A36A7] hover:bg-violet-100'
                        }`}
                      >
                        {subj}
                      </button>
                    ))}
                    {canAddCustomSubject && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomSubjects((prev) =>
                            prev.some((item) => item.toLowerCase() === trimmedSubject.toLowerCase())
                              ? prev
                              : [...prev, trimmedSubject],
                          );
                          setSubject(trimmedSubject);
                          setTopic('');
                        }}
                        className="inline-flex rounded-full border border-dashed border-[#8A36A7] bg-white px-3 py-1 text-[11px] font-medium leading-tight text-[#8A36A7] transition hover:bg-violet-50"
                      >
                        + Add "{trimmedSubject}"
                      </button>
                    )}
                  </span>
                )}
                {suggestionsLoading && <span role="status" className="mt-1.5 block text-[11px] font-normal text-slate-400">Finding topics…</span>}
              </label>
              <label className="text-xs font-semibold text-slate-700">
                <RequiredLabel>Topic</RequiredLabel>
                <input
                  required
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3.5 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#8A36A7] focus:ring-2 focus:ring-[#8A36A7]/20 transition-all placeholder:text-slate-400"
                  placeholder="Choose or enter topic"
                />
                {mergedTopicSuggestions.length > 0 && (
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {mergedTopicSuggestions.map((topicName) => (
                      <button
                        type="button"
                        key={topicName}
                        onClick={() => setTopic(topicName)}
                        className={`inline-flex rounded-full border px-3 py-1 text-[11px] leading-tight transition ${
                          topic.trim().toLowerCase() === topicName.toLowerCase()
                            ? 'border-[#8A36A7] bg-[#8A36A7] text-white font-semibold'
                            : 'border-violet-200 bg-violet-50/80 text-[#8A36A7] hover:bg-violet-100'
                        }`}
                      >
                        {topicName}
                      </button>
                    ))}
                  </span>
                )}
              </label>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">
                <RequiredLabel>Difficulty</RequiredLabel>
                <div className="relative mt-1">
                  <select
                    required
                    value={difficulty}
                    onChange={(event) => setDifficulty(event.target.value)}
                    className="block w-full appearance-none rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-xs sm:text-sm text-slate-900 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 cursor-pointer transition-all"
                  >
                    <option value="">Choose difficulty</option>
                    {['Beginner', 'Intermediate', 'Advanced', 'Expert', 'Mixed'].map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                </div>
              </label>
              <div className="text-xs font-semibold text-slate-700">
                <label className="block">
                  <RequiredLabel>Interview round</RequiredLabel>
                  <div className="relative mt-1">
                    <select
                      required
                      aria-label="Interview round"
                      value={roundChoice}
                      onChange={(event) => setRoundChoice(event.target.value)}
                      className="block w-full appearance-none rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#8A36A7] focus:ring-2 focus:ring-[#8A36A7]/20 cursor-pointer transition-all"
                    >
                      <option value="">Choose interview round</option>
                      {profileRounds.map((r) => <option key={r} value={r}>{r}</option>)}
                      <option value="__other__">Other…</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  </div>
                </label>
                {roundChoice === '__other__' && (
                  <input
                    required
                    aria-label="Custom interview round"
                    value={customRound}
                    onChange={(event) => setCustomRound(event.target.value)}
                    className="mt-2 block w-full rounded-xl border border-slate-300 bg-white py-2 px-3.5 text-xs sm:text-sm text-slate-900 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 transition-all placeholder:text-slate-400"
                    placeholder="Enter custom interview round"
                  />
                )}
              </div>
            </div>

            {/* Compact 4-parameter numeric grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-0.5">
              <label className="text-xs font-semibold text-slate-700">
                <RequiredLabel>Questions (1–50)</RequiredLabel>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={2}
                  aria-label="Questions"
                  placeholder="10"
                  value={number}
                  onChange={(event) => { const value = normalizeWholeNumberInput(event.target.value); if (value !== null) setNumber(value); }}
                  aria-invalid={!isWholeNumberInRange(number, 1, 50)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3 text-xs sm:text-sm text-slate-900 text-center font-medium focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 focus:outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                <RequiredLabel>Duration (mins)</RequiredLabel>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={duration}
                  onChange={(event) => setDuration(Number(event.target.value))}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3 text-xs sm:text-sm text-slate-900 text-center font-medium focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 focus:outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                <RequiredLabel>Marks/Q (1–100)</RequiredLabel>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={3}
                  aria-label="Marks per question"
                  value={marks}
                  onChange={(event) => { const value = normalizeWholeNumberInput(event.target.value); if (value !== null) setMarks(value); }}
                  aria-invalid={!isWholeNumberInRange(marks, 1, 100)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3 text-xs sm:text-sm text-slate-900 text-center font-medium focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 focus:outline-none"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                <span>Neg Marks (0–100)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={3}
                  aria-label="Negative marks"
                  value={negativeMarks}
                  onChange={(event) => { const value = normalizeWholeNumberInput(event.target.value); if (value !== null) setNegativeMarks(value); }}
                  aria-invalid={!isWholeNumberInRange(negativeMarks, 0, 100)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3 text-xs sm:text-sm text-slate-900 text-center font-medium focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 focus:outline-none"
                />
              </label>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F9F9F9] px-4 py-3 text-xs text-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span><strong>Total marks:</strong> {totalMarks}</span>
                <span><strong>Pace:</strong> {validQuestionCount > 0 ? `${minsPerQuestion.toFixed(1)} min/Q` : '—'}</span>
                <span><strong>Negative marks:</strong> {validNegMarks > 0 ? `-${validNegMarks} / wrong` : 'None'}</span>
              </div>
              {tightPace && (
                <p role="status" className="mt-1.5 font-medium text-amber-700">
                  Tight pace: under 1.0 min per question. Consider increasing duration or reducing questions.
                </p>
              )}
            </div>

            <div className="pt-1">
              <button
                disabled={configuring || missingFields.length > 0}
                aria-describedby={missingFields.length > 0 ? 'configure-missing-fields' : undefined}
                className="w-full rounded-xl bg-violet-700 py-2.5 px-4 font-semibold text-xs sm:text-sm text-white transition-colors hover:bg-violet-800 disabled:opacity-50 cursor-pointer"
              >
                {configuring ? 'Preparing questions…' : 'Prepare assessment'}
              </button>
              {missingFields.length > 0 && (
                <p id="configure-missing-fields" className="mt-2 text-xs text-slate-500">
                  Complete required fields: {missingFields.join(', ')}
                </p>
              )}
            </div>
          </form></article>
        <article className="rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-5 lg:sticky lg:top-6"><div className="flex items-center gap-2"><History className="h-5 w-5 text-violet-700" /><h2 className="font-semibold">Assessment history</h2></div>{history.length ? <ul className="mt-4 space-y-2">{history.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3"><div><p className="text-sm font-medium">{item.assessment_title}</p><p className="text-xs text-slate-500">{item.status} · {item.evaluation_status ?? 'result pending'}</p></div>{item.completed_at && <button onClick={() => void openResult(item.id)} className="text-sm font-semibold text-violet-700">View report</button>}</li>)}</ul> : <p className="mt-4 text-sm text-slate-500">Completed attempts will appear here.</p>}</article>
      </div>}
      {statusMessage && !active && !result && <p role="status" className="text-sm text-emerald-700">{statusMessage}</p>}
    </section>
  );
}
