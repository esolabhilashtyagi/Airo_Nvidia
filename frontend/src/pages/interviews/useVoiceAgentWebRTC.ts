import { useCallback, useEffect, useRef, useState } from 'react';
import { interviewsApi as servicesInterviewsApi } from '../../api/services';

export type VoiceAgentConnectionMode = 'idle' | 'connecting' | 'webrtc' | 'browser_fallback' | 'error';

interface UseVoiceAgentWebRTCOptions {
  interviewId?: string | null;
  enabled: boolean;
  jdData?: string;
  resumeData?: string;
  durationMinutes?: number;
  language?: string;
}

/**
 * Implements the FastRTC / Gemini Voice Agent lifecycle:
 * 1. POST /api/v1/interviews/{id}/voice-session  -> calls {BASE}/interview/session/update
 * 2. If configured: negotiates RTCPeerConnection offer via POST {BASE}/webrtc/offer
 * 3. Binds peer via POST /api/v1/interviews/{id}/voice-input-hook -> calls {BASE}/input_hook
 *    (voice_name is bound to hardcoded "Gacrux" on the voice agent backend).
 * 4. On reconnect, re-offers and re-hooks against the SAME session_id.
 * 5. If VOICE_AGENT_BASE_URL is not configured, falls back cleanly to browser voice mode.
 */
export function useVoiceAgentWebRTC({
  interviewId,
  enabled,
  jdData,
  resumeData,
  durationMinutes = 10,
  language = 'en-US',
}: UseVoiceAgentWebRTCOptions) {
  const [connectionMode, setConnectionMode] = useState<VoiceAgentConnectionMode>('idle');
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const audioOutputRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const baseUrlRef = useRef<string | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ]);

  const cleanup = useCallback(() => {
    if (pcRef.current) {
      try { pcRef.current.close(); } catch { }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch { }
      });
      localStreamRef.current = null;
    }
    setIsAiSpeaking(false);
  }, []);

  const connectPeer = useCallback(
    async (baseUrl: string, sessionId: string) => {
      if (!interviewId) return;
      cleanup();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000,
          channelCount: 1,
        },
        video: false,
      });
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current,
        iceTransportPolicy: 'all',
        iceCandidatePoolSize: 10,
      });
      pcRef.current = pc;

      pc.oniceconnectionstatechange = () => {
        console.log('[WebRTC] iceConnectionState:', pc.iceConnectionState);
      };
      pc.onconnectionstatechange = () => {
        console.log('[WebRTC] connectionState:', pc.connectionState);
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (pcRef.current === pc) {
            console.warn(
              '[WebRTC] Peer connection failed (likely NAT/firewall without TURN relay or server drop). Falling back to Live Browser Voice.',
            );
            setErrorMessage(
              'WebRTC audio connection failed (TURN relay / network issue). Browser fallback voice is disabled.',
            );
            cleanup();
            setConnectionMode('error');
          }
        }
      };

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      // Match the working FastRTC client: create a 'text' data channel and call
      // POST /input_hook ONLY after the server sends {"type": "send_input"}.
      const dc = pc.createDataChannel('text');
      let bindInFlight = false;
      let bindInputHookFn: (() => Promise<void>) | null = null;
      dc.onopen = () => console.log('[WebRTC] dataChannel open');
      dc.onmessage = (evt) => {
        console.log('[WebRTC] dataChannel msg:', evt.data);
        try {
          const msg = JSON.parse(String(evt.data || '{}'));
          if (msg?.type === 'error' && msg?.message) {
            setErrorMessage(String(msg.message));
          } else if (msg?.type === 'send_input' && bindInputHookFn && !bindInFlight) {
            console.log('[WebRTC] Server requested send_input — binding input_hook now!');
            bindInFlight = true;
            void bindInputHookFn().finally(() => {
              bindInFlight = false;
            });
          } else if (msg?.type === 'interview_end') {
            console.log('[WebRTC] interview_end received from server');
          }
        } catch { }
      };

      const attachRemoteStream = (remoteStream: MediaStream) => {
        const el = audioOutputRef.current;
        if (!el) {
          console.warn('[WebRTC] audioOutputRef not mounted yet; retrying attach…');
          setTimeout(() => attachRemoteStream(remoteStream), 150);
          return;
        }
        el.srcObject = remoteStream;
        el.muted = false;
        el.volume = 1.0;
        el.play()
          .then(() => console.log('[WebRTC] Remote AI audio playing'))
          .catch((err) => {
            console.warn('[WebRTC] Autoplay blocked or play() failed:', err);
            setErrorMessage('Click anywhere on the page to enable AI voice audio.');
            const unlock = () => {
              el.play().catch(() => { });
              setErrorMessage('');
              window.removeEventListener('click', unlock);
            };
            window.addEventListener('click', unlock, { once: true });
          });

        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            if (ctx.state === 'suspended') {
              ctx.resume().catch(() => { });
            }
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            const src = ctx.createMediaStreamSource(remoteStream);
            src.connect(analyser);
            const bins = new Uint8Array(analyser.frequencyBinCount);
            const poll = () => {
              if (!pcRef.current) {
                ctx.close().catch(() => { });
                return;
              }
              analyser.getByteFrequencyData(bins);
              const avg = bins.reduce((a, b) => a + b, 0) / bins.length;
              setIsAiSpeaking(avg > 12);
              requestAnimationFrame(poll);
            };
            poll();
          }
        } catch { }
      };

      pc.ontrack = (event) => {
        console.log('[WebRTC] ontrack received:', event.track.kind, 'streams:', event.streams.length);
        if (event.track.kind !== 'audio') return;
        const remoteStream = event.streams[0] || new MediaStream([event.track]);
        attachRemoteStream(remoteStream);
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // FastRTC/aiortc expects non-trickle ICE candidates embedded inside the offer SDP.
      if (pc.iceGatheringState !== 'complete') {
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(() => {
            pc.removeEventListener('icegatheringstatechange', onStateChange);
            resolve();
          }, 4000);
          const onStateChange = () => {
            if (pc.iceGatheringState === 'complete') {
              clearTimeout(timeout);
              pc.removeEventListener('icegatheringstatechange', onStateChange);
              resolve();
            }
          };
          pc.addEventListener('icegatheringstatechange', onStateChange);
        });
      }

      // Use Vite's same-origin proxy in dev so the browser preserves the
      // `airo_webrtc_pod` sticky-session cookie across /webrtc/offer and /input_hook.
      let effectiveBaseUrl = baseUrl;
      if (import.meta.env.DEV) {
        try {
          effectiveBaseUrl = new URL(baseUrl).pathname.replace(/\/+$/, '');
        } catch {
          effectiveBaseUrl = baseUrl;
        }
      }

      const webrtcId = Math.random().toString(36).substring(7);
      const rawSessionId = sessionId.replace(/^interview_/, '');
      const offerRes = await fetch(`${effectiveBaseUrl}/webrtc/offer`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sdp: pc.localDescription?.sdp,
          type: pc.localDescription?.type,
          webrtc_id: webrtcId,
          interview_id: rawSessionId,
        }),
      });
      if (!offerRes.ok) {
        throw new Error(`WebRTC offer failed (${offerRes.status})`);
      }
      const answer = await offerRes.json();
      await pc.setRemoteDescription(new RTCSessionDescription({
        type: answer.type || 'answer',
        sdp: answer.sdp,
      }));
      const targetWebrtcId = answer.webrtc_id || webrtcId;
      console.log('[WebRTC] Remote SDP answer set; waiting for send_input…', { rawSessionId, targetWebrtcId });

      const bindInputHook = async () => {
        // Send input_hook directly from the browser so sticky-session routing keeps
        // /webrtc/offer and /input_hook on the same FastRTC pod (PDF page 3).
        // Fall back to the backend proxy only if CORS blocks the direct call.
        try {
          const hookRes = await fetch(`${effectiveBaseUrl}/input_hook`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              webrtc_id: targetWebrtcId,
              voice_name: 'Gacrux',
              session_id: rawSessionId,
              language,
            }),
          });
          if (!hookRes.ok) {
            throw new Error(`Direct input_hook failed (${hookRes.status})`);
          }
          console.log('[WebRTC] Direct input_hook bound:', await hookRes.json());
        } catch (directErr) {
          console.warn('[WebRTC] Direct input_hook failed, trying backend proxy:', directErr);
          const proxyRes = await servicesInterviewsApi.bindVoiceInputHook(interviewId, {
            webrtc_id: targetWebrtcId,
            session_id: rawSessionId,
            voice_name: 'Gacrux',
            language,
          });
          console.log('[WebRTC] Proxy input_hook bound:', proxyRes);
        }
      };

      bindInputHookFn = bindInputHook;

      // Log inbound audio RTP stats so we can verify bytes are actually arriving.
      let statTicks = 0;
      const statsIv = setInterval(async () => {
        if (!pcRef.current || pcRef.current !== pc || statTicks >= 10) {
          clearInterval(statsIv);
          return;
        }
        statTicks += 1;
        try {
          const stats = await pc.getStats();
          stats.forEach((report) => {
            if (report.type === 'inbound-rtp' && report.kind === 'audio') {
              console.log(
                `[WebRTC] audio-in #${statTicks}:`,
                'bytes:', report.bytesReceived ?? 0,
                'packets:', report.packetsReceived ?? 0,
                'audioLevel:', report.audioLevel ?? 0,
              );
            }
            if (report.type === 'outbound-rtp' && report.kind === 'audio') {
              console.log(
                `[WebRTC] audio-out #${statTicks}:`,
                'bytes:', report.bytesSent ?? 0,
                'packets:', report.packetsSent ?? 0,
              );
            }
          });
        } catch { }
      }, 2500);

      setConnectionMode('webrtc');
    },
    [cleanup, interviewId, language],
  );

  useEffect(() => {
    if (!enabled || !interviewId) {
      cleanup();
      setConnectionMode('idle');
      return;
    }

    let cancelled = false;
    setConnectionMode('connecting');
    setErrorMessage('');

    void (async () => {
      try {
        const init = await servicesInterviewsApi.initVoiceSession(interviewId, {
          jd_data: jdData,
          resume_data: resumeData,
          interview_time: durationMinutes * 60,
        });
        if (cancelled) return;

        if (!init.voice_agent_enabled || !init.base_url || !init.session_id) {
          setConnectionMode('browser_fallback');
          return;
        }

        baseUrlRef.current = init.base_url;
        sessionIdRef.current = init.session_id;
        if (Array.isArray(init.ice_servers) && init.ice_servers.length > 0) {
          iceServersRef.current = init.ice_servers;
        }
        await connectPeer(init.base_url, init.session_id);
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(err instanceof Error ? err.message : 'Voice agent connection failed');
          setConnectionMode('error');
        }
      }
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [cleanup, connectPeer, durationMinutes, enabled, interviewId, jdData, resumeData]);

  const reconnect = useCallback(async () => {
    if (baseUrlRef.current && sessionIdRef.current) {
      setConnectionMode('connecting');
      await connectPeer(baseUrlRef.current, sessionIdRef.current);
    }
  }, [connectPeer]);

  return {
    connectionMode,
    isAiSpeaking,
    errorMessage,
    audioOutputRef,
    reconnect,
    disconnect: cleanup,
  };
}
