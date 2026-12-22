import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Hourglass, Loader2, ShieldCheck, VideoOff } from 'lucide-react';
import { FullScreenWarningModal } from './FullScreenWarningModal';

interface StartInterviewRoomProps {
  candidateName: string;
  durationMinutes?: number;
  currentQuestionIndex: number;
  totalQuestions: number;
  interviewerMessage?: string | null;
  liveTranscript: string;
  isSpeaking: boolean;
  isListening: boolean;
  isBusy: boolean;
  onLeave: () => void;
  onManualSubmit?: () => void;
  onAnswerChange?: (val: string) => void;
  answer?: string;
  audioOutputRef?: React.RefObject<HTMLAudioElement | null>;
  voiceTransportLabel?: string;
  defaultShowTextInput?: boolean;
}

export const StartInterviewRoom: React.FC<StartInterviewRoomProps> = ({
  candidateName,
  durationMinutes = 10,
  currentQuestionIndex,
  totalQuestions,
  interviewerMessage,
  liveTranscript,
  isSpeaking,
  isListening,
  isBusy,
  onLeave,
  onManualSubmit,
  onAnswerChange,
  answer = '',
  audioOutputRef,
  voiceTransportLabel,
  defaultShowTextInput = false,
}) => {
  const webcamRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [remainingTime, setRemainingTime] = useState(durationMinutes * 60);
  const [networkQuality, setNetworkQuality] = useState<'Excellent' | 'Average' | 'Poor' | 'Disconnected'>('Excellent');
  const [networkBars, setNetworkBars] = useState<number[]>([35, 55, 78, 96]);
  const [candidateVoiceLevel, setCandidateVoiceLevel] = useState(0);
  const [candidateSpeaking, setCandidateSpeaking] = useState(false);
  const [voiceColor, setVoiceColor] = useState<'green' | 'orange' | 'red'>('green');
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showTextInput, setShowTextInput] = useState(defaultShowTextInput);
  const [isWrappingUp, setIsWrappingUp] = useState(false);
  const [closingInterview, setClosingInterview] = useState(false);
  const [shortcutNotice, setShortcutNotice] = useState('');

  // Fullscreen & tab-switch proctoring state
  const [hasConsentedFs, setHasConsentedFs] = useState(false);
  const [isFullScreenModalOpen, setIsFullScreenModalOpen] = useState(false);
  const [fullScreenExitCount, setFullScreenExitCount] = useState(0);
  const [fullScreenCountdown, setFullScreenCountdown] = useState(20);
  const hasConsentedFsRef = useRef(false);
  const hasEndedRef = useRef(false);
  const fullScreenExitCountRef = useRef(0);
  const warningPendingRef = useRef(false);
  const fullScreenTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoSubmitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shortcutNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isLastMinute = (remainingTime > 0 && remainingTime <= 60) || isWrappingUp;
  const displayNetworkStatus = typeof navigator !== 'undefined' && !navigator.onLine ? 'Disconnected' : networkQuality;

  // Countdown timer
  useEffect(() => {
    setRemainingTime(durationMinutes * 60);
    setIsWrappingUp(false);
    const iv = setInterval(() => {
      setRemainingTime((prev) => {
        if (prev <= 1) {
          setIsWrappingUp(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [durationMinutes]);

  // Network quality meter
  useEffect(() => {
    const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    const updateNetworkStatus = () => {
      if (!navigator.onLine) {
        setNetworkQuality('Disconnected');
        setNetworkBars([15, 15, 15, 15]);
        return;
      }
      if (!connection) {
        setNetworkQuality('Excellent');
        setNetworkBars([1, 2, 3, 4].map((_, i) => Math.max(20, Math.min(100, 95 - i * 10 + Math.random() * 12))));
        return;
      }
      const rtt = connection.rtt || 0;
      const effectiveType = connection.effectiveType || '4g';
      let quality: 'Excellent' | 'Average' | 'Poor' = 'Excellent';
      let strength = 100;
      if (effectiveType === 'slow-2g' || effectiveType === '2g' || rtt > 700) {
        quality = 'Poor';
        strength = 30;
      } else if (effectiveType === '3g' || rtt > 300) {
        quality = 'Average';
        strength = 60;
      }
      setNetworkQuality(quality);
      setNetworkBars([1, 2, 3, 4].map((_, i) => Math.max(15, Math.min(100, strength - i * 12 + Math.random() * 20))));
    };
    updateNetworkStatus();
    const iv = setInterval(updateNetworkStatus, 1200);
    connection?.addEventListener?.('change', updateNetworkStatus);
    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);
    return () => {
      clearInterval(iv);
      connection?.removeEventListener?.('change', updateNetworkStatus);
      window.removeEventListener('online', updateNetworkStatus);
      window.removeEventListener('offline', updateNetworkStatus);
    };
  }, []);

  // Webcam + live microphone waveform analyser
  useEffect(() => {
    let active = true;
    let audioContext: AudioContext | null = null;
    let animationFrame = 0;

    async function startMedia() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (webcamRef.current) {
          webcamRef.current.srcObject = stream;
          webcamRef.current.play().catch(() => {});
        }
        setCameraReady(true);

        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx && stream.getAudioTracks().length > 0) {
          audioContext = new AudioCtx();
          const analyser = audioContext.createAnalyser();
          analyser.fftSize = 2048;
          const mic = audioContext.createMediaStreamSource(stream);
          mic.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const detectVoice = () => {
            if (!active) return;
            analyser.getByteFrequencyData(dataArray);
            let voiceEnergy = 0;
            let highestFreq = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const freq = (i * (audioContext?.sampleRate || 48000)) / analyser.fftSize;
              const value = dataArray[i];
              if (value > 20) highestFreq = freq;
              voiceEnergy += value;
            }
            const normalized = Math.min(100, voiceEnergy / 120);
            setCandidateVoiceLevel(normalized);
            setCandidateSpeaking(normalized > 10);
            if (highestFreq > 2000) setVoiceColor('green');
            else if (highestFreq >= 1000) setVoiceColor('orange');
            else setVoiceColor('red');
            animationFrame = requestAnimationFrame(detectVoice);
          };
          detectVoice();
        }
      } catch {
        if (active) {
          setCameraError('Camera or microphone permission was denied.');
        }
      }
    }

    void startMedia();

    return () => {
      active = false;
      if (animationFrame) cancelAnimationFrame(animationFrame);
      if (audioContext && audioContext.state !== 'closed') {
        audioContext.close().catch(() => {});
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const stopAllMedia = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (webcamRef.current) {
      webcamRef.current.srcObject = null;
    }
  }, []);

  const stopFullScreenCountdown = useCallback(() => {
    if (fullScreenTimerRef.current) {
      clearInterval(fullScreenTimerRef.current);
      fullScreenTimerRef.current = null;
    }
    if (autoSubmitTimeoutRef.current) {
      clearTimeout(autoSubmitTimeoutRef.current);
      autoSubmitTimeoutRef.current = null;
    }
  }, []);

  const handleConfirmLeave = useCallback(() => {
    if (hasEndedRef.current) return;
    hasEndedRef.current = true;
    stopFullScreenCountdown();
    setIsFullScreenModalOpen(false);
    setClosingInterview(true);
    stopAllMedia();
    setShowLeaveModal(false);
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    onLeave();
  }, [onLeave, stopAllMedia, stopFullScreenCountdown]);

  const confirmLeaveRef = useRef(handleConfirmLeave);
  useEffect(() => {
    confirmLeaveRef.current = handleConfirmLeave;
  }, [handleConfirmLeave]);

  const isCurrentlyFullScreen = () => {
    if (typeof document === 'undefined') return false;
    return !!(
      document.fullscreenElement ||
      (document as any).webkitFullscreenElement ||
      (document as any).mozFullScreenElement ||
      (document as any).msFullscreenElement
    );
  };

  const startFullScreenCountdown = useCallback(() => {
    stopFullScreenCountdown();
    setFullScreenCountdown(20);
    let timeLeft = 20;
    fullScreenTimerRef.current = setInterval(() => {
      timeLeft -= 1;
      setFullScreenCountdown(timeLeft);
      if (timeLeft <= 0) {
        stopFullScreenCountdown();
        setIsFullScreenModalOpen(false);
        confirmLeaveRef.current();
      }
    }, 1000);
  }, [stopFullScreenCountdown]);

  const recordWarning = useCallback(() => {
    if (hasEndedRef.current || !hasConsentedFsRef.current) return;
    if (warningPendingRef.current) return;
    warningPendingRef.current = true;
    const nextCount = fullScreenExitCountRef.current + 1;
    fullScreenExitCountRef.current = nextCount;
    setFullScreenExitCount(nextCount);
    setIsFullScreenModalOpen(true);

    if (nextCount < 3) {
      startFullScreenCountdown();
    } else {
      stopFullScreenCountdown();
      autoSubmitTimeoutRef.current = setTimeout(() => {
        confirmLeaveRef.current();
      }, 3000);
    }
  }, [startFullScreenCountdown, stopFullScreenCountdown]);

  const handleReturnToFullScreen = useCallback(async () => {
    try {
      const elem = document.documentElement;
      if (!isCurrentlyFullScreen() && elem.requestFullscreen) {
        await elem.requestFullscreen();
      }
    } catch {
      // Allow continuing even if browser blocks programmatic fullscreen.
    }
    warningPendingRef.current = false;
    hasConsentedFsRef.current = true;
    setHasConsentedFs(true);
    stopFullScreenCountdown();
    setIsFullScreenModalOpen(false);
    setFullScreenCountdown(20);
  }, [stopFullScreenCountdown]);

  // Monitor fullscreen exits, tab switches, restricted shortcuts, and page unload
  useEffect(() => {
    const showShortcutToast = (msg: string) => {
      setShortcutNotice(msg);
      if (shortcutNoticeTimerRef.current) clearTimeout(shortcutNoticeTimerRef.current);
      shortcutNoticeTimerRef.current = setTimeout(() => setShortcutNotice(''), 2500);
    };

    const handleFullscreenChange = () => {
      if (hasEndedRef.current || !hasConsentedFsRef.current) return;
      if (isCurrentlyFullScreen()) {
        warningPendingRef.current = false;
        stopFullScreenCountdown();
        setIsFullScreenModalOpen(false);
        setFullScreenCountdown(20);
      } else {
        recordWarning();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden && hasConsentedFsRef.current && !hasEndedRef.current) {
        recordWarning();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'f5' || key === 'f12') {
        e.preventDefault();
        showShortcutToast('Refreshing and developer tools are restricted during the interview.');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && ['r', 't', 'n', 'w'].includes(key)) {
        e.preventDefault();
        showShortcutToast('That browser shortcut is restricted during the interview.');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && key === 'i') {
        e.preventDefault();
        showShortcutToast('Developer tools are restricted during the interview.');
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasEndedRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      stopFullScreenCountdown();
      if (shortcutNoticeTimerRef.current) clearTimeout(shortcutNoticeTimerRef.current);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasConsentedFs, recordWarning, stopFullScreenCountdown]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const barHeights = [6, 9, 13, 17, 21, 25, 20, 16, 12, 9, 7, 9, 12, 16, 20, 25, 21, 17, 13, 9, 6];

  return (
    <div className="relative min-h-[calc(100vh-4rem)] w-full overflow-hidden rounded-3xl bg-white pb-10">
      {/* Scoped keyframes matching StartInterview.jsx */}
      <style>{`
        @keyframes orb-wave-spread {
          0% { transform: scale(0.65); opacity: 0.85; }
          50% { opacity: 0.45; }
          100% { transform: scale(2.2); opacity: 0; }
        }
        @keyframes orb-wave-spread-fast {
          0% { transform: scale(0.65); opacity: 0.95; }
          50% { opacity: 0.55; }
          100% { transform: scale(2.3); opacity: 0; }
        }
        @keyframes brain-orb-rotate {
          0% { transform: perspective(850px) rotateY(-10deg) rotateX(4deg) translateY(0px) scale(1); }
          25% { transform: perspective(850px) rotateY(0deg) rotateX(-4deg) translateY(-6px) scale(1.02); }
          50% { transform: perspective(850px) rotateY(10deg) rotateX(3deg) translateY(0px) scale(1); }
          75% { transform: perspective(850px) rotateY(0deg) rotateX(5deg) translateY(5px) scale(0.99); }
          100% { transform: perspective(850px) rotateY(-10deg) rotateX(4deg) translateY(0px) scale(1); }
        }
        @keyframes brain-orb-rotate-speaking {
          0% { transform: perspective(850px) rotateY(-12deg) rotateX(5deg) translateY(0px) scale(1.02); }
          25% { transform: perspective(850px) rotateY(0deg) rotateX(-5deg) translateY(-8px) scale(1.06); }
          50% { transform: perspective(850px) rotateY(12deg) rotateX(4deg) translateY(0px) scale(1.02); }
          75% { transform: perspective(850px) rotateY(0deg) rotateX(6deg) translateY(6px) scale(1.01); }
          100% { transform: perspective(850px) rotateY(-12deg) rotateX(5deg) translateY(0px) scale(1.02); }
        }
        @keyframes orb-ring-spin-1 {
          0% { transform: perspective(700px) rotateX(68deg) rotateY(15deg) rotateZ(0deg); }
          100% { transform: perspective(700px) rotateX(68deg) rotateY(15deg) rotateZ(360deg); }
        }
        @keyframes orb-ring-spin-2 {
          0% { transform: perspective(700px) rotateX(-55deg) rotateY(-20deg) rotateZ(360deg); }
          100% { transform: perspective(700px) rotateX(-55deg) rotateY(-20deg) rotateZ(0deg); }
        }
        @keyframes orb-core-pulse {
          0%, 100% { transform: scale(1); opacity: 0.75; }
          50% { transform: scale(1.15); opacity: 1; }
        }
      `}</style>

      {/* Top Status Banners */}
      {isWrappingUp && (
        <div className="fixed left-1/2 top-4 z-[60] -translate-x-1/2 rounded-full bg-red-600 px-5 py-2 text-center text-xs font-medium text-white shadow-lg sm:text-sm">
          Time&apos;s up — please wrap up your final answer and click Leave Interview when ready.
        </div>
      )}
      {shortcutNotice && (
        <div className="fixed left-1/2 top-16 z-[60] -translate-x-1/2 rounded-full bg-amber-500 px-5 py-2 text-center text-xs font-semibold text-white shadow-lg">
          {shortcutNotice}
        </div>
      )}
      {closingInterview && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="flex max-w-md flex-col items-center gap-4 text-center text-white">
            <Loader2 className="h-12 w-12 animate-spin text-violet-400" />
            <h3 className="text-xl font-bold">Ending Your Interview</h3>
            <p className="text-sm text-slate-300">
              Disconnecting your live voice session…
            </p>
          </div>
        </div>
      )}

      {/* Top Status Bar */}
      <div className="flex flex-wrap items-center justify-end gap-3 p-4 sm:p-5">
        <div className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-600 shadow-sm md:flex">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>End-to-end encrypted</span>
        </div>

        <button
          type="button"
          onClick={() => void handleReturnToFullScreen()}
          className="hidden cursor-pointer items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs font-semibold text-violet-700 shadow-sm transition hover:bg-violet-100 md:flex"
        >
          {hasConsentedFs ? 'Focus Mode Active' : 'Enable Focus Mode'}
        </button>

        {/* Network Quality Meter */}
        <div className="flex items-center gap-3 rounded-full border border-[#ece8ff] bg-white px-4 py-2 shadow-sm">
          <div className="flex h-[20px] items-end gap-[3px]">
            {networkBars.map((bar, idx) => (
              <div
                key={idx}
                className={`w-[4px] rounded-full transition-all duration-500 ${
                  displayNetworkStatus === 'Disconnected' || displayNetworkStatus === 'Poor'
                    ? 'bg-red-500'
                    : displayNetworkStatus === 'Average'
                      ? 'bg-yellow-500'
                      : 'bg-emerald-500'
                }`}
                style={{ height: `${bar}%`, minHeight: '6px', maxHeight: '20px' }}
              />
            ))}
          </div>
          <div className="leading-tight">
            <div className="text-[12px] font-semibold text-[#1d1d1d]">{displayNetworkStatus}</div>
            <div className="text-[10px] text-slate-500">{displayNetworkStatus} • Live</div>
          </div>
        </div>

        {/* Countdown Timer */}
        <div
          className={`flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-md transition-all duration-300 ${
            isLastMinute ? 'animate-pulse bg-red-600' : 'bg-[#8935e3]'
          }`}
        >
          <Hourglass className="mr-2 h-4 w-4" />
          Time Left: {formatTime(remainingTime)}
        </div>
      </div>

      {/* Centered Header */}
      <div className="mt-2 px-4 text-center sm:mt-6">
        <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">🎙️ AI Interview Connected</h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Wait for the AI interviewer to complete each question before responding.
        </p>
        <p className="mt-1 text-xs font-medium text-violet-700">
          Question {currentQuestionIndex} of {totalQuestions} •{' '}
          {isSpeaking ? 'Megan is speaking…' : isListening ? 'Listening to your answer…' : isBusy ? 'Processing your answer…' : 'Active'}
          {voiceTransportLabel ? ` • ${voiceTransportLabel}` : ''}
        </p>
      </div>

      {/* Two Side-by-Side Cards */}
      <div className="mt-8 flex w-full flex-col items-center justify-center gap-6 px-4 lg:flex-row lg:gap-8">
        {/* Left Card: Candidate Live Webcam */}
        <div
          className={`relative h-[260px] w-full max-w-[530px] overflow-hidden rounded-[28px] border-[2px] bg-slate-900 transition-all duration-300 sm:h-[330px] md:h-[375px] ${
            candidateSpeaking || isListening
              ? 'border-[#8935e3] shadow-[0_0_20px_rgba(137,53,227,0.45)]'
              : 'border-slate-200 shadow-lg'
          }`}
        >
          {/* 21-Bar Floating Voice Meter */}
          <div className="absolute left-4 top-4 z-20 rounded-2xl bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur-md">
            <div className="flex h-[22px] w-[82px] items-center justify-center gap-[2px]">
              {barHeights.map((h, i) => {
                const center = 10;
                const distance = Math.abs(i - center);
                const threshold = distance * 6;
                const isActive = isListening || candidateSpeaking ? candidateVoiceLevel > threshold || (isListening && i % 2 === 0) : false;
                return (
                  <div
                    key={i}
                    className={`w-[3px] rounded-full transition-all duration-100 ${
                      isActive
                        ? voiceColor === 'orange'
                          ? 'bg-orange-500'
                          : voiceColor === 'red'
                            ? 'bg-red-500'
                            : 'bg-emerald-500'
                        : 'bg-slate-200'
                    }`}
                    style={{
                      height: `${isActive ? h : 5}px`,
                      opacity: isActive ? 1 : 0.6,
                    }}
                  />
                );
              })}
            </div>
          </div>

          <video
            ref={webcamRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full -scale-x-100 object-cover transition-opacity duration-300 ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
          />

          {!cameraReady && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900 text-center text-white">
              <VideoOff className="h-10 w-10 text-slate-400" />
              <p className="text-sm font-medium text-slate-200">{cameraError || 'Starting camera…'}</p>
            </div>
          )}

          {/* Candidate Name Pill */}
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2 rounded-full bg-black/55 px-4 py-2 backdrop-blur-md">
            <div className={`h-2 w-2 rounded-full ${candidateSpeaking || isListening ? 'animate-pulse bg-emerald-400' : 'bg-slate-400'}`} />
            <span className="text-[13px] font-medium capitalize text-white">{candidateName || 'Candidate'}</span>
          </div>
        </div>

        {/* Right Card: Megan AI Interviewer Neural Brain Orb */}
        <div
          className={`relative flex h-[260px] w-full max-w-[530px] select-none items-center justify-center overflow-hidden rounded-[28px] border-[2px] bg-[#030612] transition-all duration-300 sm:h-[330px] md:h-[375px] ${
            isSpeaking
              ? 'border-[#8935e3] shadow-[0_0_24px_rgba(137,53,227,0.6)]'
              : 'border-slate-200/80 shadow-[0_4px_24px_rgba(0,0,0,0.18)]'
          }`}
        >
          {/* Cosmic Radial Glow */}
          <div
            className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${isSpeaking ? 'opacity-95' : 'opacity-70'}`}
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(6, 182, 212, 0.24) 0%, rgba(137, 53, 227, 0.22) 35%, rgba(4, 7, 20, 0.88) 75%, #030612 100%)',
            }}
          />

          {/* Constellation Dot Grid */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.08]"
            style={{
              backgroundImage: 'radial-gradient(rgba(255,255,255,0.85) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />

          {/* Spreading Radar / Energy Waves */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className={`absolute h-[180px] w-[180px] rounded-full border sm:h-[240px] sm:w-[240px] md:h-[280px] md:w-[280px] ${
                  isSpeaking
                    ? idx === 0
                      ? 'border-purple-400/60 shadow-[0_0_25px_rgba(168,85,247,0.55)]'
                      : 'border-purple-400/45 shadow-[0_0_18px_rgba(168,85,247,0.4)]'
                    : idx === 0
                      ? 'border-cyan-400/35 shadow-[0_0_15px_rgba(6,182,212,0.35)]'
                      : 'border-cyan-400/25 shadow-[0_0_10px_rgba(6,182,212,0.25)]'
                }`}
                style={{
                  animationName: isSpeaking ? 'orb-wave-spread-fast' : 'orb-wave-spread',
                  animationDuration: isSpeaking ? '2.4s' : '4.2s',
                  animationTimingFunction: 'cubic-bezier(0.15, 0.85, 0.35, 1)',
                  animationIterationCount: 'infinite',
                  animationDelay: `${idx * (isSpeaking ? 0.8 : 1.4)}s`,
                }}
              />
            ))}
            <div
              className={`absolute h-[150px] w-[150px] rounded-full blur-2xl transition-all duration-500 sm:h-[190px] sm:w-[190px] ${
                isSpeaking ? 'scale-125 bg-purple-600/30' : 'scale-100 bg-cyan-500/25'
              }`}
              style={{ animation: 'orb-core-pulse 3.5s ease-in-out infinite' }}
            />
          </div>

          {/* 3D Gyroscopic Orbital Rings */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              className="absolute h-[210px] w-[210px] rounded-full border border-dashed border-cyan-400/45 sm:h-[280px] sm:w-[280px] md:h-[320px] md:w-[320px]"
              style={{ animation: 'orb-ring-spin-1 22s linear infinite' }}
            >
              <div className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_10px_#22d3ee]" />
            </div>
            <div
              className="absolute h-[200px] w-[200px] rounded-full border border-purple-400/40 sm:h-[260px] sm:w-[260px] md:h-[300px] md:w-[300px]"
              style={{ animation: 'orb-ring-spin-2 28s linear infinite' }}
            >
              <div className="absolute bottom-0 left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-purple-300 shadow-[0_0_10px_#c084fc]" />
            </div>
          </div>

          {/* Central 3D Floating Neural Brain */}
          <div
            className="relative z-10 flex h-[175px] w-[175px] items-center justify-center sm:h-[225px] sm:w-[225px] md:h-[265px] md:w-[265px]"
            style={{
              animation: `${isSpeaking ? 'brain-orb-rotate-speaking 6s' : 'brain-orb-rotate 10s'} ease-in-out infinite`,
              transformStyle: 'preserve-3d',
            }}
          >
            <svg
              viewBox="0 0 260 220"
              className={`h-full w-full select-none transition-all duration-500 ${
                isSpeaking
                  ? 'scale-105 drop-shadow-[0_0_26px_rgba(168,85,247,0.9)] drop-shadow-[0_0_46px_rgba(6,182,212,0.65)]'
                  : 'scale-100 drop-shadow-[0_0_20px_rgba(6,182,212,0.7)] drop-shadow-[0_0_36px_rgba(137,53,227,0.45)]'
              }`}
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="Megan AI Neural Brain"
            >
              <defs>
                <radialGradient id="brainAura" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={isSpeaking ? '#a855f7' : '#22d3ee'} stopOpacity="0.45" />
                  <stop offset="55%" stopColor="#6366f1" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#030612" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="brainStroke" x1="25" y1="30" x2="235" y2="185" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="48%" stopColor="#60a5fa" />
                  <stop offset="100%" stopColor="#c084fc" />
                </linearGradient>
                <linearGradient id="brainFill" x1="40" y1="20" x2="220" y2="195" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#0891b2" stopOpacity="0.35" />
                  <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.38" />
                </linearGradient>
                <filter id="nodeGlow" x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="2.8" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Soft ambient aura */}
              <ellipse cx="130" cy="108" rx="112" ry="86" fill="url(#brainAura)" />

              {/* Outer glowing brain silhouette */}
              <path
                d="M78 158 C50 156 32 134 36 108 C28 92 34 68 54 58 C58 38 78 24 102 28 C116 18 144 18 158 28 C184 22 208 38 212 60 C230 70 236 96 226 114 C230 138 210 158 184 158 C176 168 164 172 152 168 C144 180 134 192 126 198 C122 184 120 172 118 164 C104 170 88 168 78 158 Z"
                fill="url(#brainFill)"
                stroke="url(#brainStroke)"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />

              {/* Gyri / internal neural fold lines */}
              <path d="M56 82 C74 70 92 78 96 96 C100 112 86 124 72 120" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.85" strokeLinecap="round" />
              <path d="M74 52 C92 48 106 58 108 74 C118 68 134 70 140 84" stroke="#67e8f9" strokeWidth="1.5" strokeOpacity="0.8" strokeLinecap="round" />
              <path d="M124 38 C128 54 120 66 130 78 C140 90 124 106 114 114 C106 120 108 136 120 144" stroke="#818cf8" strokeWidth="1.6" strokeOpacity="0.85" strokeLinecap="round" />
              <path d="M148 44 C166 44 180 56 178 72 C192 76 198 92 190 108" stroke="#c084fc" strokeWidth="1.5" strokeOpacity="0.85" strokeLinecap="round" />
              <path d="M138 112 C154 104 174 112 178 128 C182 142 168 152 152 148" stroke="#a855f7" strokeWidth="1.5" strokeOpacity="0.85" strokeLinecap="round" />
              <path d="M54 126 C64 138 82 144 98 138 C110 148 128 150 144 142" stroke="#38bdf8" strokeWidth="1.3" strokeOpacity="0.7" strokeLinecap="round" />

              {/* Interconnected neural mesh edges */}
              <g stroke="#67e8f9" strokeOpacity="0.5" strokeWidth="1">
                <line x1="60" y1="90" x2="88" y2="62" />
                <line x1="88" y1="62" x2="122" y2="48" />
                <line x1="122" y1="48" x2="162" y2="52" />
                <line x1="162" y1="52" x2="196" y2="76" />
                <line x1="196" y1="76" x2="204" y2="118" />
                <line x1="204" y1="118" x2="168" y2="142" />
                <line x1="168" y1="142" x2="126" y2="138" />
                <line x1="126" y1="138" x2="82" y2="142" />
                <line x1="82" y1="142" x2="56" y2="122" />
                <line x1="56" y1="122" x2="60" y2="90" />
                <line x1="88" y1="62" x2="112" y2="92" />
                <line x1="122" y1="48" x2="112" y2="92" />
                <line x1="112" y1="92" x2="152" y2="88" />
                <line x1="162" y1="52" x2="152" y2="88" />
                <line x1="152" y1="88" x2="196" y2="76" />
                <line x1="152" y1="88" x2="168" y2="142" />
                <line x1="112" y1="92" x2="126" y2="138" />
                <line x1="60" y1="90" x2="112" y2="92" />
                <line x1="152" y1="88" x2="204" y2="118" />
                <line x1="82" y1="142" x2="112" y2="92" />
                <line x1="126" y1="138" x2="130" y2="184" />
              </g>

              {/* Glowing synaptic nodes */}
              <g filter="url(#nodeGlow)">
                {[
                  [60, 90, 3.2, '#22d3ee'],
                  [88, 62, 3.8, '#67e8f9'],
                  [122, 48, 3.5, '#60a5fa'],
                  [162, 52, 3.8, '#a78bfa'],
                  [196, 76, 3.2, '#c084fc'],
                  [204, 118, 3.4, '#a855f7'],
                  [168, 142, 3.6, '#c084fc'],
                  [126, 138, 4.0, '#38bdf8'],
                  [82, 142, 3.4, '#22d3ee'],
                  [56, 122, 3.0, '#67e8f9'],
                  [112, 92, 4.6, '#e0f2fe'],
                  [152, 88, 4.4, '#f3e8ff'],
                  [130, 184, 3.0, '#818cf8'],
                ].map(([cx, cy, r, fill], idx) => (
                  <circle
                    key={idx}
                    cx={Number(cx)}
                    cy={Number(cy)}
                    r={Number(r)}
                    fill={String(fill)}
                    className={isSpeaking ? 'animate-pulse' : ''}
                    style={{ animationDelay: `${idx * 120}ms` }}
                  />
                ))}
              </g>
            </svg>
          </div>

          {/* Top-Right Equalizer Status Pill */}
          <div className="absolute right-4 top-4 z-20 flex items-center gap-1.5 rounded-full border border-white/10 bg-black/60 px-3 py-1.5 shadow-lg backdrop-blur-md">
            <div className="flex h-[12px] items-center gap-[2px]">
              <span className={`w-[2px] rounded-full transition-all ${isSpeaking ? 'h-3 animate-pulse bg-purple-400' : 'h-1.5 bg-cyan-400/60'}`} />
              <span className={`w-[2px] rounded-full transition-all ${isSpeaking ? 'h-4 animate-pulse bg-cyan-400' : 'h-2.5 bg-cyan-400/70'}`} />
              <span className={`w-[2px] rounded-full transition-all ${isSpeaking ? 'h-2.5 animate-pulse bg-purple-400' : 'h-1.5 bg-cyan-400/60'}`} />
            </div>
            <span className="text-[11px] font-medium tracking-wide text-slate-200">
              {isSpeaking ? 'Speaking' : isListening ? 'Listening' : 'Active'}
            </span>
          </div>

          {/* Bottom-Left Label Pill */}
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2 rounded-full border border-white/10 bg-black/65 px-4 py-2 shadow-lg backdrop-blur-md">
            <div className={`h-2 w-2 animate-pulse rounded-full ${isSpeaking ? 'bg-emerald-400' : 'bg-cyan-400'}`} />
            <span className="text-[13px] font-medium tracking-wide text-white">Megan AI Interviewer</span>
          </div>
        </div>
      </div>

      {/* Subtle Live Question & Transcript Bar */}
      {(interviewerMessage || liveTranscript) && (
        <div className="mx-auto mt-6 max-w-4xl space-y-2 px-4 text-center">
          {interviewerMessage && (
            <p className="rounded-2xl border border-slate-200/80 bg-slate-50/90 px-5 py-3 text-sm font-medium text-slate-800 shadow-sm">
              {interviewerMessage}
            </p>
          )}
          {liveTranscript && (
            <p className="text-xs italic text-slate-500">You: “{liveTranscript}”</p>
          )}
        </div>
      )}

      {/* Discreet Optional Text Fallback */}
      {showTextInput && onManualSubmit && onAnswerChange && (
        <div className="mx-auto mt-4 flex max-w-2xl items-center gap-2 px-4">
          <input
            type="text"
            value={answer}
            onChange={(e) => onAnswerChange(e.target.value)}
            placeholder="Type your response if mic isn't working…"
            className="flex-1 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm outline-none focus:border-violet-600"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && answer.trim()) onManualSubmit();
            }}
          />
          <button
            type="button"
            disabled={isBusy || !answer.trim()}
            onClick={onManualSubmit}
            className="rounded-full bg-[#8935e3] px-5 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
          >
            Send
          </button>
        </div>
      )}

      {/* Centered Red Leave Interview Button */}
      <div className="mt-7 flex flex-col items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setShowLeaveModal(true)}
          className="cursor-pointer rounded-full bg-[#ef4444] px-8 py-3 text-sm font-semibold text-white shadow-md transition-all hover:bg-red-600 active:scale-[0.98]"
        >
          Leave Interview
        </button>
        {onManualSubmit && (
          <button
            type="button"
            onClick={() => setShowTextInput((prev) => !prev)}
            className="text-[11px] font-medium text-slate-400 underline-offset-2 hover:text-slate-600 hover:underline"
          >
            {showTextInput ? 'Hide keyboard input' : 'Type instead'}
          </button>
        )}
      </div>

      {/* Leave Interview Confirmation Modal */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-purple-100 bg-white p-6 text-center shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">End &amp; Leave Interview?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Your live voice session will be disconnected and you will return to the interviews page.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setShowLeaveModal(false)}
                className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Continue Interview
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleConfirmLeave}
                className="rounded-full bg-[#ef4444] px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-50"
              >
                {isBusy ? 'Leaving…' : 'Leave Interview'}
              </button>
            </div>
          </div>
        </div>
      )}
      {audioOutputRef && <audio ref={audioOutputRef} autoPlay playsInline className="hidden" />}
      <FullScreenWarningModal
        open={isFullScreenModalOpen}
        exitCount={fullScreenExitCount}
        countdown={fullScreenCountdown}
        onReturnToFullScreen={handleReturnToFullScreen}
        isSubmitting={isBusy || closingInterview}
      />
    </div>
  );
};
