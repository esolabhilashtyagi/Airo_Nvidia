import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/auth';
import { Lock, Mail, ArrowRight, Eye, EyeOff } from 'lucide-react';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          prompt: (listener?: (notification: {
            isNotDisplayed?: () => boolean;
            isSkippedMoment?: () => boolean;
          }) => void) => void;
        };
      };
    };
  }
}

function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Sign-In script.'));
    document.head.appendChild(script);
  });
}

export const LoginPage: React.FC = () => {
  const { login, googleLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const registrationState = location.state as { registered?: boolean; email?: string } | null;
  const justRegistered = registrationState?.registered === true;

  const [email, setEmail] = useState(() => (justRegistered ? registrationState?.email ?? '' : ''));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    let clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
    if (!clientId) {
      try {
        const cfg = await authApi.getGoogleConfig();
        clientId = (cfg.client_id || '').trim();
      } catch (err: any) {
        setError(err?.message || 'Unable to check Google Sign-In configuration.');
        return;
      }
    }

    if (!clientId) {
      setError('Google sign-in requires GOOGLE_CLIENT_ID in backend/.env. Add your Google OAuth Web Client ID and restart the backend.');
      return;
    }

    try {
      await loadGoogleScript();
    } catch (err: any) {
      setError(err?.message || 'Google Sign-In could not be loaded.');
      return;
    }

    if (!window.google?.accounts?.id) {
      setError('Google Sign-In is unavailable in this browser.');
      return;
    }

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response) => {
        if (!response.credential) {
          setError('Google sign-in did not return a credential.');
          return;
        }
        setError(null);
        setIsSubmitting(true);
        try {
          await googleLogin(response.credential);
          navigate('/dashboard');
        } catch (err: any) {
          setError(err.message || 'Google sign-in failed.');
        } finally {
          setIsSubmitting(false);
        }
      },
    });

    window.google.accounts.id.prompt((notification) => {
      if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
        setError('Google sign-in popup was blocked or dismissed. Allow popups or sign in with your email and password.');
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-4xl font-bold leading-tight text-slate-900">Welcome Back!</h2>
        <p className="text-[17px] text-slate-500 mt-1.5">Sign in to continue your learning and career journey.</p>
      </div>

      {location.state?.registered && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-[15px] text-emerald-800">
          Account created. Enter your email and password to sign in.
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[15px]">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-base font-semibold text-slate-700">
            Email Address
          </label>
          <div className="mt-1.5 relative">
            <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email address"
              className="w-full pl-11 pr-4 py-3.5 bg-white border border-slate-200 rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-[#8A36A6]/20 focus:border-[#8A36A6] text-slate-900 placeholder-slate-400"
            />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className="block text-base font-semibold text-slate-700">
            Password
          </label>
          <div className="mt-1.5 relative">
            <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={justRegistered ? 'new-password' : 'current-password'}
              autoFocus={justRegistered}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full pl-11 pr-11 py-3.5 bg-white border border-slate-200 rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-[#8A36A6]/20 focus:border-[#8A36A6] text-slate-900 placeholder-slate-400"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-[15px]">
          <label className="inline-flex items-center gap-2 text-slate-500 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#8A36A6] focus:ring-[#8A36A6]"
            />
            <span>Remember me for 30 days</span>
          </label>
          <Link to="/forgot-password" className="font-medium text-[#8A36A6] hover:underline">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-lg text-base font-semibold text-white bg-[#8A36A6] hover:bg-[#752B8E] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#8A36A6] transition-colors disabled:opacity-50"
        >
          {isSubmitting ? 'Authenticating...' : 'Sign In'}
          <ArrowRight className="w-5 h-5" />
        </button>
      </form>

      <div className="relative flex items-center justify-center">
        <div className="w-full border-t border-slate-200" />
        <span className="bg-white px-3 text-sm text-slate-400 shrink-0">or continue with</span>
        <div className="w-full border-t border-slate-200" />
      </div>

      <button
        type="button"
        disabled={isSubmitting}
        onClick={() => void handleGoogleSignIn()}
        className="w-full flex items-center justify-center gap-2.5 py-3.5 px-4 rounded-lg border border-slate-200 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
          <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.23 1.18-3.25 0-6.01-2.19-7-5.15H.99v3.14C3.01 21.17 7.19 24 12 24z" />
          <path fill="#FBBC05" d="M5 14.02c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.16H.99C.36 7.42 0 8.85 0 11.66s.36 4.24.99 5.5l4.01-3.14z" />
          <path fill="#EA4335" d="M12 4.75c1.79 0 3.4.62 4.67 1.82l3.5-3.5C18.07 1.19 15.3 0 12 0 7.19 0 3.01 2.83.99 6.16l4.01 3.14c.99-2.96 3.75-5.15 7-5.15z" />
        </svg>
        <span>Sign in with Google</span>
      </button>

      <div className="pt-1 flex items-center justify-center gap-1.5 whitespace-nowrap text-base text-slate-500">
        <span>New to AAIRO?</span>
        <Link to="/register" className="font-semibold text-[#8A36A6] hover:text-[#752B8E]">
          Create an account
        </Link>
      </div>
    </div>
  );
};
