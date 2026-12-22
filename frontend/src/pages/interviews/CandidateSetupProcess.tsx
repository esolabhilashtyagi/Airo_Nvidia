import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Camera,
  CameraOff,
  Check,
  ClipboardList,
  Mic,
  MicOff,
  ShieldCheck,
  Wifi,
  X,
} from 'lucide-react';

interface CandidateSetupProcessProps {
  title?: string;
  subtitle?: string;
  jobRole?: string;
  targetCompany?: string;
  interviewRound?: string;
  totalQuestions?: number;
  onJoin: () => void;
  onCancel: () => void;
}

type MicTestStatus = 'idle' | 'testing' | 'passed' | 'failed';
type NetworkQuality = 'Excellent' | 'Average' | 'Poor' | 'Stable' | 'Disconnected';

export const CandidateSetupProcess: React.FC<CandidateSetupProcessProps> = ({
  title = 'Welcome to AAIRO Interview Lounge',
  subtitle = "We'll guide you through a few quick checks to make sure your camera, microphone, and connection are ready for your AI interview.",
  jobRole,
  targetCompany,
  interviewRound,
  totalQuestions,
  onJoin,
  onCancel,
}) => {
  const [showConsentModal, setShowConsentModal] = useState(true);
  const [hasConsented, setHasConsented] = useState(false);

  const [cameraOn, setCameraOn] = useState(false);
  const [cameraConfirmModal, setCameraConfirmModal] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const [micOn, setMicOn] = useState(false);
  const [micVerified, setMicVerified] = useState(false);
  const [micTestModalOpen, setMicTestModalOpen] = useState(false);
  const [micTestStatus, setMicTestStatus] = useState<MicTestStatus>('idle');
  const [micTestProgress, setMicTestProgress] = useState(0);
  const [micWaveformDetected, setMicWaveformDetected] = useState(false);
  const [micSpeechDetected, setMicSpeechDetected] = useState(false);
  const [micLiveLevel, setMicLiveLevel] = useState(0);
  const [micTestError, setMicTestError] = useState('');
  const [micTestAudioUrl, setMicTestAudioUrl] = useState<string | null>(null);

  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const [networkQuality, setNetworkQuality] = useState<NetworkQuality>('Excellent');
  const [networkBars, setNetworkBars] = useState<number[]>([35, 55, 78, 96]);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  const webcamRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micAudioChunksRef = useRef<Blob[]>([]);
  const micTestFrameRef = useRef<number | null>(null);
  const micTestAudioContextRef = useRef<AudioContext | null>(null);
  const micTestStreamRef = useRef<MediaStream | null>(null);
  const micTestRunRef = useRef(0);

  const displayNetworkStatus: NetworkQuality = !isOnline ? 'Disconnected' : networkQuality;

  // Live network quality monitoring
  useEffect(() => {
    const connection =
      (navigator as any).connection ||
      (navigator as any).mozConnection ||
      (navigator as any).webkitConnection;

    const updateNetworkStatus = () => {
      const online = navigator.onLine;
      setIsOnline(online);
      if (!online) {
        setNetworkQuality('Disconnected');
        setNetworkBars([10, 10, 10, 10]);
        return;
      }
      if (!connection) {
        setNetworkQuality('Stable');
        setNetworkBars([1, 2, 3, 4].map((_, index) => Math.max(15, Math.min(100, 90 - index * 10 + Math.random() * 15))));
        return;
      }

      const rtt = connection.rtt || 0;
      const effectiveType = connection.effectiveType || '4g';
      let quality: NetworkQuality = 'Excellent';
      let strength = 100;

      if (effectiveType === 'slow-2g' || effectiveType === '2g' || rtt > 700) {
        quality = 'Poor';
        strength = 25;
      } else if (effectiveType === '3g' || rtt > 300) {
        quality = 'Average';
        strength = 55;
      }

      setNetworkQuality(quality);
      setNetworkBars([1, 2, 3, 4].map((_, index) => Math.max(10, Math.min(100, strength - index * 12 + Math.random() * 20))));
    };

    updateNetworkStatus();
    const interval = setInterval(updateNetworkStatus, 1200);
    connection?.addEventListener?.('change', updateNetworkStatus);
    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);

    return () => {
      clearInterval(interval);
      connection?.removeEventListener?.('change', updateNetworkStatus);
      window.removeEventListener('online', updateNetworkStatus);
      window.removeEventListener('offline', updateNetworkStatus);
    };
  }, []);

  const stopMicTestResources = (stopStream = true) => {
    if (micTestFrameRef.current !== null) {
      cancelAnimationFrame(micTestFrameRef.current);
      micTestFrameRef.current = null;
    }
    if (micTestAudioContextRef.current) {
      micTestAudioContextRef.current.close().catch(() => {});
      micTestAudioContextRef.current = null;
    }
    if (stopStream && micTestStreamRef.current) {
      micTestStreamRef.current.getTracks().forEach((track) => track.stop());
      micTestStreamRef.current = null;
    }
  };

  const stopCamera = () => {
    if (webcamRef.current) {
      webcamRef.current.srcObject = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const stopAllMedia = () => {
    micTestRunRef.current += 1;
    stopMicTestResources(true);
    stopCamera();
    if (micTestAudioUrl) {
      URL.revokeObjectURL(micTestAudioUrl);
    }
  };

  // Cleanup all streams on unmount
  useEffect(() => {
    return () => {
      stopAllMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCamera = async () => {
    setCameraError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is not supported in this browser.');
        return false;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);
      if (webcamRef.current) {
        webcamRef.current.srcObject = stream;
        webcamRef.current.play().catch(() => {});
      }
      return true;
    } catch {
      setCameraError('Unable to access camera. Please allow camera permission.');
      return false;
    }
  };

  const handleCameraToggle = () => {
    if (!cameraOn) {
      setCameraConfirmModal(true);
    } else {
      setCameraOn(false);
      stopCamera();
    }
  };

  const closeMicTestModal = () => {
    micTestRunRef.current += 1;
    stopMicTestResources(true);
    setMicTestModalOpen(false);
    setMicTestStatus('idle');
    setMicTestProgress(0);
    setMicWaveformDetected(false);
    setMicSpeechDetected(false);
    setMicLiveLevel(0);
    setMicTestError('');
  };

  const startMicVerificationTest = async () => {
    const MIC_TEST_DURATION_MS = 2500;
    const MIC_CALIBRATION_MS = 600;
    const MIN_SPEECH_FRAMES = 6;
    const MIN_SPEECH_STREAK_FRAMES = 3;
    const MIN_PEAK_OVER_BASELINE = 0.01;

    const runId = ++micTestRunRef.current;

    setMicTestStatus('testing');
    setMicTestProgress(0);
    setMicWaveformDetected(false);
    setMicSpeechDetected(false);
    setMicLiveLevel(0);
    setMicTestError('');
    stopMicTestResources(true);

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicTestStatus('failed');
      setMicOn(false);
      setMicVerified(false);
      setMicTestError('Microphone check is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      if (runId !== micTestRunRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      micTestStreamRef.current = stream;
      micAudioChunksRef.current = [];

      if (typeof MediaRecorder !== 'undefined') {
        const mimeTypes = [
          'audio/webm;codecs=opus',
          'audio/mp4',
          'audio/webm',
          'audio/ogg;codecs=opus',
        ];
        const mimeType = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) || '';
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        micMediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) micAudioChunksRef.current.push(event.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(micAudioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          setMicTestAudioUrl(URL.createObjectURL(blob));
        };
        recorder.start();
      }

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioContext = new AudioCtx();
      micTestAudioContextRef.current = audioContext;

      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.15;
      source.connect(analyser);

      const data = new Uint8Array(analyser.fftSize);
      let waveChangeFrames = 0;
      let speechFrames = 0;
      let speechStreak = 0;
      let longestSpeechStreak = 0;
      let maxRms = 0;
      let previousRms = 0;
      const baselineSamples: number[] = [];
      const startedAt = performance.now();
      let lastSampleTime = 0;

      const tick = () => {
        if (runId !== micTestRunRef.current) {
          stopMicTestResources(true);
          return;
        }
        const now = performance.now();
        const elapsed = now - startedAt;

        if (now - lastSampleTime >= 50) {
          lastSampleTime = now;
          analyser.getByteTimeDomainData(data);

          let sumSquares = 0;
          for (let i = 0; i < data.length; i++) {
            const centered = (data[i] - 128) / 128;
            sumSquares += centered * centered;
          }
          const rms = Math.sqrt(sumSquares / data.length);
          maxRms = Math.max(maxRms, rms);

          const calibrationDone = elapsed >= MIC_CALIBRATION_MS;
          if (!calibrationDone) baselineSamples.push(rms);

          const sortedBaseline = [...baselineSamples].sort((a, b) => a - b);
          const baselineRms = sortedBaseline.length ? sortedBaseline[Math.floor(sortedBaseline.length / 2)] : 0;

          const waveDeltaThreshold = Math.max(0.004, baselineRms * 0.8);
          const speechThreshold = Math.max(0.01, baselineRms * 1.5);
          const delta = Math.abs(rms - previousRms);
          previousRms = rms;

          if (calibrationDone) {
            if (delta > waveDeltaThreshold) waveChangeFrames++;
            if (rms > speechThreshold) {
              speechFrames++;
              speechStreak++;
              longestSpeechStreak = Math.max(longestSpeechStreak, speechStreak);
            } else {
              speechStreak = 0;
            }
          }

          setMicTestProgress(Math.min(100, (elapsed / MIC_TEST_DURATION_MS) * 100));
          setMicLiveLevel(Math.min(1, rms * 20));
          setMicWaveformDetected(waveChangeFrames >= 3 || maxRms - baselineRms > 0.01);
          setMicSpeechDetected(speechFrames >= MIN_SPEECH_FRAMES / 2 && longestSpeechStreak >= 1);
        }

        if (elapsed >= MIC_TEST_DURATION_MS) {
          const sortedBaseline = [...baselineSamples].sort((a, b) => a - b);
          const baselineFinal = sortedBaseline.length ? sortedBaseline[Math.floor(sortedBaseline.length / 2)] : 0;

          const hasWaveMovement =
            waveChangeFrames >= 3 || maxRms - baselineFinal > Math.max(0.01, baselineFinal * 1.2);
          const hasSpeech =
            speechFrames >= MIN_SPEECH_FRAMES &&
            longestSpeechStreak >= MIN_SPEECH_STREAK_FRAMES &&
            maxRms > baselineFinal + MIN_PEAK_OVER_BASELINE;

          if (micMediaRecorderRef.current && micMediaRecorderRef.current.state !== 'inactive') {
            micMediaRecorderRef.current.stop();
          }

          setMicWaveformDetected(hasWaveMovement);
          setMicSpeechDetected(hasSpeech);
          stopMicTestResources(true);

          if (hasWaveMovement && hasSpeech) {
            setMicOn(true);
            setMicVerified(true);
            setMicTestStatus('passed');
            setMicTestError('');
          } else {
            setMicOn(false);
            setMicVerified(false);
            setMicTestStatus('failed');
            setMicTestError(
              !hasWaveMovement
                ? 'No audio movement detected. Check your mic is connected and not muted.'
                : 'Audio was picked up but no clear speech. Please speak louder and closer to the mic.',
            );
          }
          return;
        }

        micTestFrameRef.current = requestAnimationFrame(tick);
      };

      micTestFrameRef.current = requestAnimationFrame(tick);
    } catch {
      if (runId !== micTestRunRef.current) return;
      stopMicTestResources(true);
      setMicOn(false);
      setMicVerified(false);
      setMicTestStatus('failed');
      setMicTestError('Microphone permission denied. Please allow access and retry.');
    }
  };

  const handleMicToggle = () => {
    if (!micOn) {
      setMicTestAudioUrl(null);
      setMicTestModalOpen(true);
      void startMicVerificationTest();
    } else {
      setMicOn(false);
      setMicVerified(false);
    }
  };

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      // Ignore blocked browser prompt errors.
    }
  };

  const notificationsReady = notificationPermission === 'granted' || notificationPermission === 'unsupported';
  const checklist = [
    {
      key: 'camera',
      label: 'Enable Camera',
      description: cameraError || 'Allow camera access for live video preview',
      isDone: cameraOn,
      toggleChecked: cameraOn,
      onToggle: handleCameraToggle,
      icon: cameraOn ? <Camera className="h-5 w-5" /> : <CameraOff className="h-5 w-5" />,
    },
    {
      key: 'mic',
      label: 'Enable Microphone',
      description: 'Speak briefly during the mic check to verify audio',
      isDone: micOn && micVerified,
      toggleChecked: micOn,
      onToggle: handleMicToggle,
      icon: micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />,
    },
    {
      key: 'wifi',
      label: 'Stable Internet Connection',
      description: !isOnline
        ? 'No internet connection detected'
        : displayNetworkStatus === 'Poor'
          ? 'Slow network detected — high latency'
          : 'Reliable connection for smooth voice interaction',
      isDone: isOnline && displayNetworkStatus !== 'Disconnected',
      toggleChecked: isOnline,
      onToggle: undefined,
      icon: <Wifi className="h-5 w-5" />,
    },
    {
      key: 'notifications',
      label: 'Browser Notifications',
      description:
        notificationPermission === 'granted'
          ? 'Notifications enabled for interview alerts'
          : notificationPermission === 'denied'
            ? 'Blocked in browser settings (optional for mock practice)'
            : notificationPermission === 'unsupported'
              ? 'Not supported in this browser'
              : 'Enable alerts for session updates (optional)',
      isDone: notificationsReady,
      toggleChecked: notificationPermission === 'granted',
      onToggle: notificationPermission === 'default' ? () => void handleRequestNotifications() : undefined,
      icon: <Bell className="h-5 w-5" />,
    },
  ];

  const readyCount = checklist.filter((item) => item.isDone).length;
  const allHardwareReady = cameraOn && micOn && micVerified;

  const handleJoinNow = () => {
    stopAllMedia();
    onJoin();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 py-2">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-violet-100 bg-white p-5 shadow-sm sm:p-7">
        <div className="relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>System Calibration &amp; Lounge</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {title}
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
              {subtitle}
            </p>
            {(jobRole || interviewRound || totalQuestions) && (
              <p className="text-xs font-medium text-violet-700">
                {[jobRole, targetCompany, interviewRound, totalQuestions ? `${totalQuestions} questions` : null]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-start gap-2.5 md:items-end">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleJoinNow}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#8935e3] px-6 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-violet-700"
              >
                <span>Join Now</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                allHardwareReady
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{allHardwareReady ? 'Verified & Ready' : 'Checks Recommended'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Setup Checklist */}
        <div className="flex flex-col justify-between rounded-3xl border border-violet-100 bg-white p-5 shadow-sm sm:p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-violet-100 p-2.5 text-violet-700">
                  <ClipboardList className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Setup Checklist</h2>
                  <p className="text-xs text-slate-500">Complete your hardware checks</p>
                </div>
              </div>
              <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700">
                {readyCount} of {checklist.length} Ready
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {checklist.map((item) => (
                <div
                  key={item.key}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                    item.isDone
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-slate-200 bg-slate-50/70 hover:border-violet-200 hover:bg-white'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        item.isDone ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-200/80 text-slate-500'
                      }`}
                    >
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                          {item.label}
                        </h3>
                        {item.isDone && (
                          <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            Ready
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{item.description}</p>
                    </div>
                  </div>

                  {item.key === 'wifi' ? (
                    <div className="flex shrink-0 items-center gap-2 rounded-full border border-violet-100 bg-white px-3 py-1.5">
                      <div className="flex h-[18px] items-end gap-[3px]">
                        {networkBars.map((bar, index) => (
                          <div
                            key={index}
                            className={`w-[3.5px] rounded-full transition-all duration-500 ${
                              displayNetworkStatus === 'Disconnected' || displayNetworkStatus === 'Poor'
                                ? 'bg-red-500'
                                : displayNetworkStatus === 'Average'
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                            }`}
                            style={{ height: `${bar}%`, minHeight: '5px', maxHeight: '18px' }}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-800">{displayNetworkStatus}</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={item.onToggle}
                      disabled={!item.onToggle}
                      aria-label={item.label}
                      aria-pressed={item.toggleChecked}
                      className={`relative inline-flex h-[24px] w-[46px] shrink-0 items-center rounded-full border transition-colors ${
                        item.toggleChecked
                          ? 'border-emerald-500 bg-emerald-500'
                          : 'border-slate-300 bg-slate-300'
                      } ${!item.onToggle ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                    >
                      <span
                        className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${
                          item.toggleChecked ? 'translate-x-[23px]' : 'translate-x-[2px]'
                        }`}
                      />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-3.5 text-xs text-slate-500">
            <span
              className={`h-2 w-2 rounded-full ${allHardwareReady ? 'bg-emerald-500' : 'bg-amber-400'}`}
            />
            <span>
              {allHardwareReady
                ? "Hardware checks passed. Click Join Now when you're ready."
                : 'Enable camera & mic check, or click Join Now to enter directly.'}
            </span>
          </div>
        </div>

        {/* Camera Calibration */}
        <div className="flex flex-col justify-between rounded-3xl border border-violet-100 bg-white p-5 shadow-sm sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-violet-100 p-2.5 text-violet-700">
                <Camera className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Camera Calibration</h2>
                <p className="text-xs text-slate-500">Check video framing and lighting quality</p>
              </div>
            </div>
            {cameraOn && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                LIVE FEED
              </span>
            )}
          </div>

          <div className="relative mt-4 flex min-h-[280px] flex-1 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
            <video
              ref={webcamRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full -scale-x-100 object-cover ${cameraOn ? 'opacity-100' : 'opacity-0'}`}
            />
            {!cameraOn && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-slate-300">
                  <CameraOff className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Camera is currently disabled</p>
                  <p className="mt-1 max-w-xs text-xs text-slate-400">
                    Toggle the camera switch on the checklist to preview your video before joining.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs text-slate-500">
            <span>Center your face in the frame • Front lighting recommended</span>
            <span className="font-semibold text-slate-400">HD Preview</span>
          </div>
        </div>
      </div>

      {/* Camera Confirm Modal */}
      {cameraConfirmModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md">
          <div className="w-full max-w-md space-y-5 rounded-3xl border border-violet-100 bg-white p-6 text-center shadow-2xl sm:p-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
              <Camera className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">Enable Camera for Interview</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Allow camera access to preview your video framing before joining your mock interview room.
              </p>
            </div>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setCameraConfirmModal(false)}
                className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setCameraConfirmModal(false);
                  await startCamera();
                }}
                className="rounded-full bg-[#8935e3] px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
              >
                Confirm Access
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Microphone Diagnostic Modal */}
      {micTestModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-violet-100 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-violet-50/50 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-violet-100 p-2.5 text-violet-700">
                  <Mic className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Microphone Diagnostics</h3>
                  <p className="text-xs text-slate-500">Speak a short sentence to verify input levels.</p>
                </div>
              </div>
              {micTestStatus !== 'testing' && (
                <button
                  type="button"
                  onClick={closeMicTestModal}
                  aria-label="Close microphone test"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="space-y-4 p-6">
              <div className="space-y-3 rounded-2xl border border-violet-100 bg-violet-50/40 p-4">
                <div className="flex h-14 items-end justify-between gap-1 px-1">
                  {Array.from({ length: 24 }).map((_, index) => {
                    const wobble = 0.65 + Math.abs(Math.sin((index + micTestProgress / 10) * 0.85));
                    const barHeight = 8 + Math.min(42, micLiveLevel * 36 * wobble);
                    return (
                      <span
                        key={index}
                        className="w-1.5 rounded-full bg-[#8935e3] transition-all duration-100"
                        style={{ height: `${barHeight}px`, opacity: micTestStatus === 'testing' ? 1 : 0.45 }}
                      />
                    );
                  })}
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-violet-100">
                  <div
                    className="h-full rounded-full bg-[#8935e3] transition-all duration-200"
                    style={{ width: `${micTestProgress}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div
                  className={`rounded-2xl border p-3 text-xs ${
                    micWaveformDetected ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <p className="font-semibold">Waveform Amplitude</p>
                  <p className="mt-0.5 font-bold">
                    {micWaveformDetected ? 'Signal Detected' : 'Waiting for sound…'}
                  </p>
                </div>
                <div
                  className={`rounded-2xl border p-3 text-xs ${
                    micSpeechDetected ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <p className="font-semibold">Speech Activity</p>
                  <p className="mt-0.5 font-bold">
                    {micSpeechDetected ? 'Speech Recognized' : 'Awaiting speech…'}
                  </p>
                </div>
              </div>

              {micTestStatus === 'testing' && (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  Keep speaking in your normal tone for 2 to 3 seconds.
                </p>
              )}
              {micTestStatus === 'passed' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                  Excellent! Your microphone is calibrated and ready.
                </div>
              )}
              {micTestError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
                  {micTestError}
                </div>
              )}
              {micTestAudioUrl && micTestStatus === 'passed' && (
                <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-bold text-slate-600">Sample Audio Playback</p>
                  <audio controls className="h-8 w-full" src={micTestAudioUrl} />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
              {micTestStatus === 'testing' && (
                <button disabled className="rounded-full bg-slate-200 px-5 py-2 text-xs font-bold text-slate-500">
                  Analyzing Audio…
                </button>
              )}
              {micTestStatus === 'failed' && (
                <>
                  <button
                    type="button"
                    onClick={() => void startMicVerificationTest()}
                    className="rounded-full border border-slate-300 bg-white px-5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    Retry Test
                  </button>
                  <button
                    type="button"
                    onClick={closeMicTestModal}
                    className="rounded-full bg-slate-800 px-5 py-2 text-xs font-bold text-white hover:bg-slate-900"
                  >
                    Close
                  </button>
                </>
              )}
              {micTestStatus === 'passed' && (
                <>
                  <button
                    type="button"
                    onClick={() => void startMicVerificationTest()}
                    className="rounded-full border border-slate-300 bg-white px-5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    Test Again
                  </button>
                  <button
                    type="button"
                    onClick={closeMicTestModal}
                    className="rounded-full bg-[#8935e3] px-5 py-2 text-xs font-bold text-white hover:bg-violet-700"
                  >
                    Use Microphone
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Terms & Conditions Consent Modal */}
      {showConsentModal && !hasConsented && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="consent-modal-title"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-violet-100 bg-white shadow-2xl">
            <div className="space-y-5 overflow-y-auto p-6 sm:p-8">
              <div className="text-center">
                <h2 id="consent-modal-title" className="text-xl font-bold text-slate-900 sm:text-2xl">
                  Candidate Terms &amp; Conditions
                </h2>
                <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                  Please review and acknowledge these terms before starting your mock interview.
                </p>
              </div>

              <div className="h-56 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 sm:text-sm">
                <p>
                  <strong>1. Mock Interview Environment:</strong> This session simulates a live AI-conducted interview with camera, microphone, and optional full-screen focus mode.
                </p>
                <p>
                  <strong>2. Authentic Responses:</strong> Provide your own answers without external assistance to receive accurate evaluation feedback.
                </p>
                <p>
                  <strong>3. Audio &amp; Video Permissions:</strong> Your webcam and microphone are used locally in your browser during the session for live audio metering and speech capture.
                </p>
                <p>
                  <strong>4. AI Evaluation:</strong> Responses are evaluated after completion to generate your structured mock interview report.
                </p>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50/70 p-4">
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#7528C8] text-white">
                  <Check className="h-3.5 w-3.5" />
                </div>
                <span className="text-xs font-semibold text-slate-800 sm:text-sm">
                  I have read, understood, and agree to the mock interview guidelines above.
                </span>
              </div>

              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={onCancel}
                  className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHasConsented(true);
                    setShowConsentModal(false);
                  }}
                  className="rounded-full bg-[#8935e3] px-8 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-violet-700"
                >
                  Agree &amp; Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
