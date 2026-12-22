import React from 'react';
import { AlertTriangle, Maximize2 } from 'lucide-react';

interface FullScreenWarningModalProps {
  open: boolean;
  exitCount: number;
  countdown: number;
  onReturnToFullScreen: () => void;
  isSubmitting?: boolean;
}

export const FullScreenWarningModal: React.FC<FullScreenWarningModalProps> = ({
  open,
  exitCount,
  countdown,
  onReturnToFullScreen,
  isSubmitting = false,
}) => {
  if (!open) return null;

  const isMaxReached = exitCount >= 3;
  const isInitialPrompt = exitCount === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fullscreen-warning-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-3xl border border-violet-100 bg-white p-6 text-center shadow-2xl sm:p-8">
        <div
          className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl ${
            isMaxReached
              ? 'bg-rose-100 text-rose-600'
              : isInitialPrompt
                ? 'bg-violet-100 text-violet-700'
                : 'bg-amber-100 text-amber-600'
          }`}
        >
          {isInitialPrompt ? (
            <Maximize2 className="h-7 w-7" />
          ) : (
            <AlertTriangle className="h-7 w-7" />
          )}
        </div>

        <h3 id="fullscreen-warning-title" className="text-xl font-bold text-slate-900">
          {isMaxReached
            ? 'Maximum Warnings Reached'
            : isInitialPrompt
              ? 'Enter Full-Screen Mode'
              : `Full-Screen Warning (${exitCount}/3)`}
        </h3>

        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {isMaxReached
            ? 'You exited full-screen mode or switched tabs too many times. Your interview is being submitted automatically.'
            : isInitialPrompt
              ? 'To keep your mock interview distraction-free and realistic, please continue in full-screen mode.'
              : 'You exited full-screen mode or switched away from the interview tab. Return to full-screen before the timer expires.'}
        </p>

        {!isInitialPrompt && !isMaxReached && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-4 py-1.5 text-sm font-bold text-rose-700">
            <span>Auto-submit in</span>
            <span className="tabular-nums">{countdown}s</span>
          </div>
        )}

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            disabled={isSubmitting || isMaxReached}
            onClick={onReturnToFullScreen}
            className="inline-flex items-center gap-2 rounded-full bg-[#8935e3] px-6 py-3 text-sm font-semibold text-white shadow-md transition-all hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Maximize2 className="h-4 w-4" />
            <span>
              {isMaxReached
                ? 'Submitting Interview…'
                : isInitialPrompt
                  ? 'Start in Full Screen'
                  : 'Return to Full Screen'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
