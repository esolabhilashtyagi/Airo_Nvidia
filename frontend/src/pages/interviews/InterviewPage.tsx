import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { interviewsApi, type InterviewReport, type InterviewSession } from '../../api/interviews';
import { industriesApi } from '../../api/candidates';
import { interviewsApi as servicesInterviewsApi } from '../../api/services';
import { RequiredLabel } from '../../components/common/RequiredMark';
import { getDynamicInterviewRounds, getIndustryRoleOptions } from '../../utils/roleCatalog';
import { useAuth } from '../../context/AuthContext';
import { CandidateSetupProcess } from './CandidateSetupProcess';
import { StartInterviewRoom } from './StartInterviewRoom';
import { useVoiceAgentWebRTC } from './useVoiceAgentWebRTC';
import type { Industry } from '../../types';

export function InterviewPage() {
  const { user } = useAuth();
  const candidateName = user?.full_name || user?.email?.split('@')[0] || 'Candidate';
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [industryId, setIndustryId] = useState('');
  const [role, setRole] = useState('');
  const [round, setRound] = useState('');
  const [count, setCount] = useState<number | ''>(5);
  const [targetCompany, setTargetCompany] = useState('');
  const [yearsOfExperience, setYearsOfExperience] = useState('');
  const [questionSourceMode, setQuestionSourceMode] = useState<'standard' | 'live_scrape' | 'gemini_hunt'>('standard');
  const [jobDescription, setJobDescription] = useState('');
  const [neededSkills, setNeededSkills] = useState<string[]>([]);
  const [generatingJd, setGeneratingJd] = useState(false);
  const [interviewMode, setInterviewMode] = useState<'text' | 'voice'>('voice');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef<any>(null);
  const [session, setSession] = useState<InterviewSession | null>(null);
  const [report, setReport] = useState<InterviewReport | null>(null);
  const [voiceSetupDone, setVoiceSetupDone] = useState(false);
  const isVoiceSession = Boolean(session && (session.mode === 'voice' || interviewMode === 'voice'));
  const isVoiceActive = isVoiceSession && voiceSetupDone;
  const webrtcVoice = useVoiceAgentWebRTC({
    interviewId: session?.id,
    enabled: isVoiceActive,
    jdData: jobDescription.trim() || undefined,
    durationMinutes: 10,
    language: 'en-US',
  });
  const [answer, setAnswer] = useState('');
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Keep fresh refs so SpeechRecognition / SpeechSynthesis callbacks never read stale closures.
  const sessionRef = useRef<InterviewSession | null>(null);
  const isVoiceActiveRef = useRef(false);
  const isBusyRef = useRef(false);
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartListenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const webrtcModeRef = useRef(webrtcVoice.connectionMode);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    isVoiceActiveRef.current = isVoiceActive;
  }, [isVoiceActive]);

  useEffect(() => {
    isBusyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    webrtcModeRef.current = webrtcVoice.connectionMode;
  }, [webrtcVoice.connectionMode]);

  function clearVoiceTimers() {
    if (speakTimerRef.current) {
      clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (ttsWatchdogRef.current) {
      clearTimeout(ttsWatchdogRef.current);
      ttsWatchdogRef.current = null;
    }
    if (restartListenTimerRef.current) {
      clearTimeout(restartListenTimerRef.current);
      restartListenTimerRef.current = null;
    }
  }

  useEffect(() => {
    void industriesApi.listIndustries().then((rows) => {
      setIndustries(rows);
    }).catch((caught) => setError(caught.message));
    void interviewsApi.history().then(setHistory).catch(() => undefined);
  }, []);

  async function start() {
    setBusy(true);
    setError('');
    try {
      const row = await interviewsApi.setup({
        industry_id: industryId || null,
        job_role: role,
        target_company: targetCompany.trim() || null,
        years_of_experience: yearsOfExperience.trim() ? Number(yearsOfExperience) : null,
        question_source_mode: questionSourceMode,
        job_description: jobDescription.trim() || null,
        interview_round: round,
        number_of_questions: typeof count === 'number' ? count : 5,
        duration_minutes: 20,
        mode: interviewMode,
      });
      setSession(row);
      setReport(null);
      setAnswer('');
      setVoiceSetupDone(row.mode !== 'voice');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Interview could not be started');
    } finally {
      setBusy(false);
    }
  }

  async function respond() {
    if (!session || !answer.trim()) return;
    setBusy(true);
    setError('');
    try {
      const result = await interviewsApi.respond(session.id, answer);
      if ('mock_interview_id' in result) {
        setReport(result);
        setSession(null);
      } else {
        setSession(result);
        setAnswer('');
        if (result.status === 'completed') {
          try {
            setReport(await interviewsApi.report(result.id));
            setSession(null);
          } catch {
            // Keep the saved session available if the report request needs a retry.
          }
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Response could not be saved');
    } finally {
      setBusy(false);
    }
  }

  async function conclude() {
    if (!session) return;
    setBusy(true);
    setError('');
    try {
      setReport(await interviewsApi.conclude(session.id));
      setSession(null);
      setVoiceSetupDone(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Interview could not be concluded');
    } finally {
      setBusy(false);
    }
  }

  function speakQuestion(text: string, autoListenAfter = false) {
    clearVoiceTimers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setIsListening(false);

    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
      if (autoListenAfter && isVoiceActiveRef.current) startVoiceInput();
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch {}

    let finished = false;
    const finishSpeaking = () => {
      if (finished) return;
      finished = true;
      if (ttsWatchdogRef.current) {
        clearTimeout(ttsWatchdogRef.current);
        ttsWatchdogRef.current = null;
      }
      setIsSpeaking(false);
      if (
        autoListenAfter &&
        isVoiceActiveRef.current &&
        webrtcModeRef.current !== 'webrtc' &&
        webrtcModeRef.current !== 'connecting'
      ) {
        restartListenTimerRef.current = setTimeout(() => {
          if (isVoiceActiveRef.current && !isBusyRef.current) {
            startVoiceInput();
          }
        }, 650);
      }
    };

    // Short delay after cancel() avoids the Chromium bug where speak() is silently dropped.
    speakTimerRef.current = setTimeout(() => {
      speakTimerRef.current = null;
      if (!isVoiceActiveRef.current) {
        finishSpeaking();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = finishSpeaking;
      utterance.onerror = finishSpeaking;

      // Safety watchdog in case the browser never fires utterance.onend.
      const estimatedMs = Math.max(8000, Math.min(45000, text.length * 75 + 5000));
      ttsWatchdogRef.current = setTimeout(finishSpeaking, estimatedMs);

      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        window.speechSynthesis.speak(utterance);
      } catch {
        finishSpeaking();
      }
    }, 120);
  }

  function startVoiceInput() {
    if (!isVoiceActiveRef.current || isBusyRef.current) return;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Speech recognition is not supported in this browser. Please type your response or use Chrome/Edge.');
      return;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;

    let finalTranscript = '';
    let interimTranscript = '';
    let permissionBlocked = false;

    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += piece + ' ';
        } else {
          interim += piece;
        }
      }
      interimTranscript = interim;
      setAnswer((finalTranscript + interim).trim());
    };

    recognition.onerror = (event: any) => {
      const code = event?.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        permissionBlocked = true;
        setError('Microphone permission was blocked. Please allow microphone access or use "Type instead".');
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;

      const spoken = (finalTranscript + ' ' + interimTranscript).trim();
      const activeSession = sessionRef.current;

      if (spoken.length >= 2 && activeSession && !isBusyRef.current) {
        void (async () => {
          setBusy(true);
          isBusyRef.current = true;
          setError('');
          try {
            const result = await interviewsApi.respond(activeSession.id, spoken);
            if ('mock_interview_id' in result) {
              setReport(result);
              setSession(null);
              setVoiceSetupDone(false);
            } else {
              setSession(result);
              setAnswer('');
              if (result.status === 'completed') {
                try {
                  setReport(await interviewsApi.report(result.id));
                  setSession(null);
                  setVoiceSetupDone(false);
                } catch {}
              } else if (!result.interviewer_message) {
                setError('Follow-up question could not be generated. Please try clicking Leave Interview or typing a response.');
              }
            }
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : 'Response could not be saved');
            if (isVoiceActiveRef.current && !permissionBlocked) {
              restartListenTimerRef.current = setTimeout(() => {
                if (isVoiceActiveRef.current && !isBusyRef.current) startVoiceInput();
              }, 1000);
            }
          } finally {
            setBusy(false);
            isBusyRef.current = false;
          }
        })();
        return;
      }

      // Silence / no-speech / premature stop: keep the voice loop alive automatically.
      if (
        !permissionBlocked &&
        isVoiceActiveRef.current &&
        !isBusyRef.current &&
        webrtcModeRef.current !== 'webrtc' &&
        webrtcModeRef.current !== 'connecting'
      ) {
        restartListenTimerRef.current = setTimeout(() => {
          if (isVoiceActiveRef.current && !isBusyRef.current) {
            startVoiceInput();
          }
        }, 500);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
    }
  }

  useEffect(() => {
    // Only use the real FastRTC/Gemini WebRTC voice agent; browser fallback TTS is disabled.
    clearVoiceTimers();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    return () => {
      clearVoiceTimers();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
      }
    };
  }, [session?.id, isVoiceActive, webrtcVoice.connectionMode]);

  return <main className={isVoiceSession ? 'mx-auto w-full max-w-[1400px] space-y-4' : 'mx-auto max-w-4xl space-y-6'}>
    {!isVoiceSession && (
      <header>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Mock interview</h1>
        <p className="mt-2 text-slate-600 sm:whitespace-nowrap xl:whitespace-normal">Practice role-specific questions, follow-ups, and get structured feedback.</p>
      </header>
    )}
    {(error || (isVoiceActive && webrtcVoice.errorMessage)) && (
      <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
        {error || webrtcVoice.errorMessage}
      </div>
    )}

    {!session && !report && <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-5">
      <h2 className="text-lg font-bold text-slate-900">Configure a text interview</h2>
      <p className="mt-1 text-xs text-slate-500">Practice live interactive role-specific questions and receive evaluation feedback.</p>
      <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-700">
          <RequiredLabel>Industry</RequiredLabel>
          <div className="relative mt-1">
            <select
              required
              value={industryId}
              onChange={(event) => setIndustryId(event.target.value)}
              className="block w-full appearance-none rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-xs sm:text-sm text-slate-800 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 cursor-pointer transition-all"
            >
              <option value="">Choose industry</option>
              {industries.map((industry) => <option key={industry.id} value={industry.id}>{industry.name}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          </div>
        </label>
        <label className="text-xs font-semibold text-slate-700">
          <RequiredLabel>Target role</RequiredLabel>
          <input
            required
            list="interview-role-suggestions"
            value={role}
            placeholder="e.g. Associate AI Engineer"
            onChange={(event) => setRole(event.target.value)}
            className="mt-1 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3.5 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#8A36A7] focus:ring-2 focus:ring-[#8A36A7]/20 transition-all placeholder:text-slate-400"
          />
          <datalist id="interview-role-suggestions">
            {getIndustryRoleOptions(
              industries.find((i) => i.id === industryId)?.name,
              industries.find((i) => i.id === industryId)?.job_roles ?? [],
            ).map((opt) => (
              <option key={opt.key} value={opt.title} />
            ))}
          </datalist>
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Target Company (optional)
          <input
            type="text"
            value={targetCompany}
            onChange={(event) => setTargetCompany(event.target.value)}
            placeholder="e.g. Google, NVIDIA, Amazon"
            className="mt-1 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3.5 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#8A36A7] focus:ring-2 focus:ring-[#8A36A7]/20 transition-all placeholder:text-slate-400"
          />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Years of Experience (YOE)
          <input
            type="number"
            min={0}
            max={50}
            value={yearsOfExperience}
            onChange={(event) => setYearsOfExperience(event.target.value)}
            placeholder="e.g. 3"
            className="mt-1 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3.5 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#8A36A7] focus:ring-2 focus:ring-[#8A36A7]/20 transition-all placeholder:text-slate-400"
          />
        </label>
        <div className="sm:col-span-2 rounded-xl border border-violet-200/80 bg-violet-50/40 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-800">Step 1: Job Description & Needed Skills</p>
              <p className="text-[11px] text-slate-500">Create the JD first so questions match the exact role, company, and YOE.</p>
            </div>
            <button
              type="button"
              disabled={!role.trim() || generatingJd}
              onClick={async () => {
                if (!role.trim()) return;
                setGeneratingJd(true);
                setError('');
                try {
                  const selectedInd = industries.find((i) => i.id === industryId);
                  const res = await servicesInterviewsApi.generateJd({
                    job_role: role.trim(),
                    target_company: targetCompany.trim() || undefined,
                    years_of_experience: yearsOfExperience.trim() ? Number(yearsOfExperience) : undefined,
                    industry: selectedInd?.name,
                  });
                  setJobDescription(res.job_description);
                  setNeededSkills(res.needed_skills || []);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to generate Job Description.');
                } finally {
                  setGeneratingJd(false);
                }
              }}
              className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
            >
              {generatingJd ? 'Generating JD…' : 'Generate JD'}
            </button>
          </div>
          {neededSkills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {neededSkills.map((skill) => (
                <span key={skill} className="rounded-full bg-white border border-violet-200 px-2.5 py-0.5 text-[11px] font-medium text-violet-800">
                  {skill}
                </span>
              ))}
            </div>
          )}
          <textarea
            rows={3}
            value={jobDescription}
            onChange={(event) => setJobDescription(event.target.value)}
            placeholder="Click 'Generate JD' or paste a Job Description with needed skills..."
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-800 outline-none focus:border-violet-600"
          />
        </div>
        <div className="sm:col-span-2 space-y-1.5">
          <p className="text-xs font-semibold text-slate-700">Interview Mode</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { id: 'text', label: 'Text Interview', desc: 'Type your answers' },
              { id: 'voice', label: 'Voice Interview', desc: 'AI speaks Qs & live mic capture' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setInterviewMode(m.id as 'text' | 'voice')}
                className={`rounded-xl border p-2.5 text-left transition-all ${
                  interviewMode === m.id
                    ? 'border-violet-700 bg-violet-50 ring-1 ring-violet-700'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">{m.label}</div>
                <div className="text-[11px] text-slate-500">{m.desc}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2 space-y-1.5">
          <p className="text-xs font-semibold text-slate-700">Question Source Mode</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              { id: 'standard', label: 'Standard Bank + AI', desc: 'Approved bank + AI fill' },
              { id: 'live_scrape', label: 'Live Web Scrape', desc: 'Real asked interview Qs' },
              { id: 'gemini_hunt', label: 'Gemini AI Hunt', desc: 'Role + Company + YOE + JD' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setQuestionSourceMode(opt.id as 'standard' | 'live_scrape' | 'gemini_hunt')}
                className={`rounded-xl border p-2.5 text-left transition-all ${
                  questionSourceMode === opt.id
                    ? 'border-violet-700 bg-violet-50 ring-1 ring-violet-700'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">{opt.label}</div>
                <div className="text-[11px] text-slate-500">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>
        <label className="text-xs font-semibold text-slate-700">
          <RequiredLabel>Interview round</RequiredLabel>
          <div className="relative mt-1">
            <select
              required
              value={round}
              onChange={(event) => setRound(event.target.value)}
              className="block w-full appearance-none rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-xs sm:text-sm text-slate-800 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 cursor-pointer transition-all"
            >
              <option value="">Choose interview round</option>
              <option value="All">All Rounds (Mixed)</option>
              {getDynamicInterviewRounds(
                industries.find((i) => i.id === industryId)?.name,
                role,
              ).map((item) => <option key={item}>{item}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          </div>
        </label>
        <label className="text-xs font-semibold text-slate-700">
          <RequiredLabel>Question count</RequiredLabel>
          <input
            required
            type="number"
            min={1}
            max={20}
            value={count}
            placeholder="e.g. 5"
            onChange={(event) => setCount(event.target.value ? Number(event.target.value) : '')}
            className="mt-1 block w-full rounded-xl border border-slate-300 bg-white py-2.5 px-3.5 text-xs sm:text-sm text-slate-800 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-500/20 transition-all"
          />
        </label>
      </div>
      <button
        disabled={busy || !industryId || !role.trim() || !round || !count || count < 1 || count > 20}
        onClick={() => void start()}
        className="mt-5 rounded-xl bg-violet-700 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-violet-800 disabled:opacity-50 cursor-pointer"
      >
        {busy ? 'Starting…' : 'Start interview'}
      </button>
    </section>}

    {session && isVoiceSession && !voiceSetupDone && (
      <CandidateSetupProcess
        jobRole={session.job_role}
        targetCompany={session.target_company || undefined}
        interviewRound={session.interview_round}
        totalQuestions={session.total_questions}
        onJoin={() => setVoiceSetupDone(true)}
        onCancel={() => {
          webrtcVoice.disconnect();
          setSession(null);
          setVoiceSetupDone(false);
        }}
      />
    )}

    {session && isVoiceSession && voiceSetupDone && (
      <StartInterviewRoom
        candidateName={candidateName}
        durationMinutes={10}
        currentQuestionIndex={session.current_question_index}
        totalQuestions={session.total_questions}
        interviewerMessage={session.interviewer_message}
        liveTranscript={answer}
        isSpeaking={webrtcVoice.connectionMode === 'webrtc' ? webrtcVoice.isAiSpeaking : isSpeaking}
        isListening={isListening}
        isBusy={busy}
        onLeave={() => {
          webrtcVoice.disconnect();
          setSession(null);
          setVoiceSetupDone(false);
          setAnswer('');
        }}
        onManualSubmit={() => void respond()}
        onAnswerChange={setAnswer}
        answer={answer}
        audioOutputRef={webrtcVoice.audioOutputRef}
        defaultShowTextInput={
          typeof window !== 'undefined' &&
          !((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
        }
        voiceTransportLabel={
          webrtcVoice.connectionMode === 'webrtc'
            ? 'Gemini WebRTC (Gacrux)'
            : webrtcVoice.connectionMode === 'connecting'
              ? 'Connecting Gacrux voice…'
              : webrtcVoice.connectionMode === 'error'
                ? 'WebRTC Connection Failed'
                : 'Waiting for WebRTC…'
        }
      />
    )}

    {session && !isVoiceSession && <section className="space-y-4 rounded-xl border bg-white p-5">
      <div className="flex items-center justify-between"><p className="text-sm text-slate-500">Question {session.current_question_index} of {session.total_questions}</p>{session.ai_status === 'unavailable' && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">Follow-up temporarily unavailable</span>}</div>
      {session.interviewer_message ? <>
        <h2 className="text-xl font-semibold">{session.interviewer_message}</h2>
        <label className="block text-sm font-medium"><RequiredLabel>Your answer</RequiredLabel><textarea value={answer} onChange={(event) => setAnswer(event.target.value)} rows={7} className="mt-2 block w-full rounded-lg border p-3" /></label>
        <button disabled={busy || !answer.trim()} onClick={() => void respond()} className="rounded-lg bg-violet-700 px-4 py-2.5 font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save answer and continue'}</button>
      </> : <div role="status" className="rounded-lg bg-purple-50 p-4 text-sm text-purple-900">Your answer is saved. Follow-up is unavailable; conclude the interview to view the final review.</div>}
      <button disabled={busy} onClick={() => void conclude()} className="ml-3 rounded-lg border px-4 py-2.5 text-sm">Conclude interview</button>
      {/* Saved answers are intentionally withheld until the final interview report. */}
    </section>}

    {report && <section className="space-y-5 rounded-xl border bg-white p-5">
      <div>
        <h2 className="text-xl font-bold">Interview report</h2>
        <p className="mt-2">Evaluation status: <strong>{report.evaluation_status}</strong> ({report.evaluation_provenance})</p>
        {report.overall_score == null
          ? <p className="mt-3 rounded-lg bg-purple-50 p-4 text-purple-900">The interview is complete. No score or refined responses are available because a validated AI evaluation was not returned. Your original answers are preserved below.</p>
          : <p className="mt-3 text-3xl font-bold">{report.overall_score}%</p>}
      </div>
      <section aria-labelledby="final-responses-title" className="space-y-3">
        <div><h3 id="final-responses-title" className="font-semibold text-slate-900">Final response review</h3><p className="mt-1 text-sm text-slate-500">Your answers and fact-preserving refinements are shown after the interview is complete.</p></div>
        {report.responses.length ? report.responses.map((item) => {
          const qEval = report.question_evaluations.find(
            (ev) => typeof ev === 'object' && ev !== null && Number((ev as Record<string, unknown>).question_number) === item.question_number,
          ) as Record<string, unknown> | undefined;
          const qScore = typeof item.score === 'number'
            ? item.score
            : typeof qEval?.score === 'number'
              ? qEval.score
              : null;
          const modelAnswer =
            item.model_answer_summary ||
            (typeof qEval?.model_answer_summary === 'string' && qEval.model_answer_summary.trim()
              ? qEval.model_answer_summary.trim()
              : null);
          const scoreBadgeClass = qScore == null
            ? 'bg-slate-100 text-slate-600'
            : qScore >= 75
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : qScore >= 50
                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200';
          const rawRefined = item.refined_answer?.trim() || '';
          const refinedLower = rawRefined.toLowerCase();
          const isNonAnswerEcho =
            !rawRefined ||
            /i (do not|don't) know|can't hear|cannot hear|no answer|not sure/.test(refinedLower) ||
            (qScore != null && qScore <= 20 && rawRefined.length < 80);
          const displayedRefined = isNonAnswerEcho && modelAnswer ? modelAnswer : rawRefined || modelAnswer;
          const showSeparateModelAnswer = Boolean(modelAnswer && modelAnswer !== displayedRefined);
          return (
            <article key={item.question_number} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Question {item.question_number}</p>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${scoreBadgeClass}`}>
                  {qScore == null ? 'Score: N/A' : `Score: ${Math.round(qScore)}/100`}
                </span>
              </div>
              <h4 className="mt-1 font-medium text-slate-900">{item.question}</h4>
              <div className="mt-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your submitted answer</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.candidate_answer}</p></div>
              <div className="mt-4 rounded-lg bg-violet-50 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-violet-800">Refined response (Concept &amp; Correct Answer)</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{displayedRefined || 'A refined answer was not returned for this question. Your original response is preserved.'}</p></div>
              {showSeparateModelAnswer && (
                <div className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50/70 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Key Takeaways / Model Answer</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{modelAnswer}</p></div>
              )}
            </article>
          );
        }) : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No submitted responses are available for this interview.</p>}
      </section>
      <button className="text-sm text-violet-800 underline" onClick={() => setReport(null)}>Back to interviews</button>
    </section>}

    {history.length > 0 && !session && !report && <section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Recent interviews</h2>{history.map((row, index) => <p key={String(row.id ?? index)} className="mt-3 text-sm text-slate-700">{String(row.job_role ?? 'Interview')} · {String(row.status ?? 'unknown')} · evaluation {String(row.evaluation_status ?? 'unavailable')}</p>)}</section>}
  </main>;
}
