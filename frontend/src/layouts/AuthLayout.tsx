import React from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { WandSparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AuthLayout: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const { pathname } = useLocation();
  const isRegister = pathname.startsWith('/register');

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[40%_60%] bg-white">
      {/* Left Branded Gradient Panel (40%) */}
      <div
        className="hidden lg:flex relative overflow-hidden bg-[#9515B1] text-white flex-col justify-start"
        style={{
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
          letterSpacing: 'normal',
        }}
      >
        {/* Exact Reference SVG Background (760x1054 coordinate system) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 760 1054"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <defs>
            <linearGradient id="authPinkBg" x1="80" y1="0" x2="680" y2="1054" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#862D9F" />
              <stop offset="28%" stopColor="#9515B1" />
              <stop offset="60%" stopColor="#A51AC0" />
              <stop offset="85%" stopColor="#BC20D5" />
              <stop offset="100%" stopColor="#CC2CE7" />
            </linearGradient>
            <radialGradient id="authPinkGlow" cx="62%" cy="84%" r="52%">
              <stop offset="0%" stopColor="#D63AF0" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#D63AF0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="760" height="1054" fill="url(#authPinkBg)" />
          <rect width="760" height="1054" fill="url(#authPinkGlow)" />
          {/* Upper-left translucent diagonal polygon */}
          <polygon points="0,0 345,0 0,200" fill="#FFFFFF" fillOpacity="0.055" />
          {/* Upper-right angled polygon */}
          <polygon points="535,0 760,0 760,325 690,345" fill="#FFFFFF" fillOpacity="0.10" />
          {/* Middle-right subtle tilted overlay */}
          <polygon points="590,420 760,335 760,620 695,650" fill="#FFFFFF" fillOpacity="0.04" />
          {/* Lower overlapping diagonal plane */}
          <polygon points="0,810 760,440 760,1054 0,1054" fill="#FFFFFF" fillOpacity="0.065" />
          {/* Lower-left angular shape toward bottom center */}
          <polygon points="0,775 375,595 535,1054 0,1054" fill="#FFFFFF" fillOpacity="0.055" />
          {/* Concentric circles (cx=245, cy=700, r=227 & r=117) */}
          <circle cx="245" cy="700" r="227" fill="#FFFFFF" fillOpacity="0.07" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.5" />
          <circle cx="245" cy="700" r="117" fill="#FFFFFF" fillOpacity="0.11" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.5" />
        </svg>

        <div className="relative z-10 w-full px-[9.3%] pt-[18.6vh]">
          <span
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-[12px] sm:text-[13px] font-medium uppercase tracking-[0.04em] text-white/95"
            style={{ letterSpacing: '0.04em' }}
          >
            <WandSparkles className="h-3.5 w-3.5 shrink-0" />
            AI-POWERED CAREER PREPARATION
          </span>

          {isRegister ? (
            <>
              <h1
                className="mt-6 font-bold leading-[1.18] text-white"
                style={{ fontSize: 'clamp(2rem, 2.75vw, 3.25rem)', letterSpacing: '-0.02em' }}
              >
                Start Building Your
                <br />
                Future Today.
              </h1>
              <p
                className="mt-4 max-w-[34rem] font-normal leading-[1.45] text-white/90"
                style={{ fontSize: 'clamp(0.95rem, 1.05vw, 1.25rem)', letterSpacing: 'normal' }}
              >
                Create your account and take the next step towards smarter learning and better career opportunities.
              </p>
            </>
          ) : (
            <>
              <h1
                className="mt-6 font-bold leading-[1.18] text-white"
                style={{ fontSize: 'clamp(2rem, 2.75vw, 3.25rem)', letterSpacing: '-0.02em' }}
              >
                Your Career Journey
                <br />
                Starts Here.
              </h1>
              <p
                className="mt-4 max-w-[34rem] font-normal leading-[1.45] text-white/90"
                style={{ fontSize: 'clamp(0.95rem, 1.05vw, 1.25rem)', letterSpacing: 'normal' }}
              >
                Prepare smarter, practice confidently, and move closer to your dream career with AI-powered learning.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Right Form Panel (60%) */}
      <div className="flex flex-col justify-between bg-white px-5 py-8 sm:px-12">
        <div className="h-4" />

        <div className="mx-auto w-full max-w-[500px] my-auto">
          <img
            src="/aairo-edu-logo.png"
            alt="AAIRO edu"
            className="h-14 w-auto object-contain object-left -ml-2 mb-1"
          />
          <Outlet />
        </div>

        <footer className="pt-8 flex items-center justify-center gap-6 text-sm text-slate-400">
          <span>Terms of Service</span>
          <span>Privacy Policy</span>
          <span>Contact Support</span>
        </footer>
      </div>
    </div>
  );
};
