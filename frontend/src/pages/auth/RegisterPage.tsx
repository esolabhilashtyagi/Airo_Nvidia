import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Lock, Mail, User, ArrowRight, Eye, EyeOff, CheckCircle2 } from 'lucide-react';

const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password12', 'password123', 'password1234',
  'qwerty', 'qwerty123', 'welcome', 'welcome123', 'letmein', 'letmein123',
  'admin123', 'adminpassword123', 'candidatepass123', 'managerpass123',
  'securepassword123', 'iloveyou', 'iloveyou123', 'changeme', 'changeme123',
  '12345678', '123456789', '11111111', '00000000',
]);

const isWeakPassword = (value: string) => {
  const normalized = value.toLowerCase().replace(/[^a-z0-9]/g, '');
  return COMMON_PASSWORDS.has(normalized)
    || new Set(normalized).size <= 2
    || ['0123456789', '12345678', 'abcdefgh', 'qwerty', 'asdfgh', 'zxcvbn'].some((sequence) => normalized.includes(sequence));
};

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasMinLength = password.length >= 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasNumberOrSymbol = /[0-9!@#$%^&*(),.?":{}|<>_\-+=[\]\\/`~]/.test(password);
  const strengthScore = [hasMinLength, hasUpperCase, hasNumberOrSymbol, password.length >= 12].filter(Boolean).length;
  const strengthLabel = password.length === 0 ? '—' : strengthScore <= 1 ? 'Weak' : strengthScore <= 2 ? 'Fair' : strengthScore === 3 ? 'Good' : 'Strong';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (isWeakPassword(password)) {
      setError('Choose a less common password; avoid common words, keyboard patterns, and simple sequences.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await register(email, password, fullName);
      // Carry only the email to the manual sign-in screen. Never carry or store
      // the password; password managers may otherwise restore an older value.
      navigate('/login', { state: { registered: true, email: email.trim() } });
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please try a different email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-4xl font-bold leading-tight text-slate-900">
          Create Your Candidate{' '}
          <br />
          Account
        </h2>
        <p className="text-[17px] text-slate-500 mt-1.5">
          Join AAIRO Education and start your personalized career preparation journey.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[15px]">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reg-name" className="block text-base font-semibold text-slate-700">
            Full Name
          </label>
          <div className="mt-1.5 relative">
            <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your full name"
              className="w-full pl-11 pr-4 py-3.5 bg-white border border-slate-200 rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-[#8A36A6]/20 focus:border-[#8A36A6] text-slate-900 placeholder-slate-400"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-base font-semibold text-slate-700">
            Email Address
          </label>
          <div className="mt-1.5 relative">
            <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email address"
              className="w-full pl-11 pr-4 py-3.5 bg-white border border-slate-200 rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-[#8A36A6]/20 focus:border-[#8A36A6] text-slate-900 placeholder-slate-400"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-base font-semibold text-slate-700">
            Password
          </label>
          <div className="mt-1.5 relative">
            <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a password"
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

          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-slate-500">
                Password Strength: <span className="font-semibold text-slate-700">{strengthLabel}</span>
              </span>
              <div className="flex items-center gap-1.5 w-28">
                {[1, 2, 3, 4].map((bar) => (
                  <span
                    key={bar}
                    className={`h-1.5 flex-1 rounded-full ${
                      strengthScore >= bar ? 'bg-[#8A36A6]' : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
            </div>
            <ul className="space-y-1 text-[13px] text-slate-500">
              <li className={`flex items-center gap-2 ${hasMinLength ? 'text-emerald-700' : ''}`}>
                <CheckCircle2 className={`h-4 w-4 ${hasMinLength ? 'text-emerald-600' : 'text-slate-300'}`} />
                <span>Minimum 8 characters</span>
              </li>
              <li className={`flex items-center gap-2 ${hasUpperCase ? 'text-emerald-700' : ''}`}>
                <CheckCircle2 className={`h-4 w-4 ${hasUpperCase ? 'text-emerald-600' : 'text-slate-300'}`} />
                <span>At least one uppercase letter</span>
              </li>
              <li className={`flex items-center gap-2 ${hasNumberOrSymbol ? 'text-emerald-700' : ''}`}>
                <CheckCircle2 className={`h-4 w-4 ${hasNumberOrSymbol ? 'text-emerald-600' : 'text-slate-300'}`} />
                <span>At least one number or symbol</span>
              </li>
            </ul>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-lg text-base font-semibold text-white bg-[#8A36A6] hover:bg-[#752B8E] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#8A36A6] transition-colors disabled:opacity-50"
        >
          {isSubmitting ? 'Creating account...' : 'Create Account'}
          <ArrowRight className="w-5 h-5" />
        </button>
      </form>

      <div className="pt-1 flex items-center justify-center gap-1.5 whitespace-nowrap text-base text-slate-500">
        <span>Already have an account?</span>
        <Link to="/login" className="font-semibold text-[#8A36A6] hover:text-[#752B8E]">
          Sign in
        </Link>
      </div>
    </div>
  );
};
