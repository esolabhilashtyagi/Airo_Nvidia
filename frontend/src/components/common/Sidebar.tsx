import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  File,
  VenetianMask,
  Package2,
  BookOpenText,
  SquareUser,
  Settings2,
  ChevronDown,
  ChevronsUpDown,
  ShieldAlert,
  User as UserIcon,
  LogOut,
  AlertCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatCandidateDisplayName } from '../../utils/nameFormatter';

export const Sidebar: React.FC<{ mobileOpen?: boolean; onNavigate?: () => void }> = ({ mobileOpen = false, onNavigate }) => {
  const { user, profile, logout } = useAuth();
  const { pathname } = useLocation();
  const [myLearningOpen, setMyLearningOpen] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [onboardingToastMounted, setOnboardingToastMounted] = useState(false);
  const [onboardingToastVisible, setOnboardingToastVisible] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const toastTimersRef = useRef<number[]>([]);

  const triggerOnboardingToast = () => {
    if (user?.role !== 'candidate' || !profile || profile.onboarding_completed) return;
    toastTimersRef.current.forEach((id) => window.clearTimeout(id));
    toastTimersRef.current = [];
    setOnboardingToastMounted(true);
    setOnboardingToastVisible(false);
    const enterId = window.setTimeout(() => setOnboardingToastVisible(true), 20);
    const leaveId = window.setTimeout(() => setOnboardingToastVisible(false), 2500);
    const unmountId = window.setTimeout(() => setOnboardingToastMounted(false), 2850);
    toastTimersRef.current = [enterId, leaveId, unmountId];
  };

  useEffect(() => () => {
    toastTimersRef.current.forEach((id) => window.clearTimeout(id));
  }, []);

  useEffect(() => {
    if (!showUserMenu) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowUserMenu(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showUserMenu]);

  const overviewItems = [
    { name: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { name: 'My Resume', to: '/resume', icon: File },
    { name: 'AI Coach', to: '/coach', icon: VenetianMask },
    { name: 'Question Hub', to: '/question-bank', icon: Package2 },
  ];

  const myLearningSubItems: Array<{ name: string; to: string; disabled?: boolean }> = [
    { name: 'Learning Hub', to: '/modules' },
    { name: 'Testing Hub', to: '/testing' },
    { name: 'Mock Interview', to: '/interviews', disabled: true },
  ];
  const isMyLearningChildActive = myLearningSubItems.some((sub) => !sub.disabled && pathname.startsWith(sub.to));

  const preparationBottomItems: Array<{ name: string; to: string; icon: typeof SquareUser; disabled?: boolean }> = [
    { name: 'My Performance', to: '/reports', icon: SquareUser },
    { name: 'Settings', to: '/profile', icon: Settings2 },
  ];

  const topLevelLinkClass = (isActive: boolean) =>
    `flex items-center gap-3 px-3 py-2 rounded-lg text-[15px] font-medium text-[#334155] transition-colors ${isActive
      ? 'cursor-default'
      : 'cursor-pointer hover:bg-slate-100/80 hover:text-[#334155]'
    }`;

  const handleModuleClick = () => {
    triggerOnboardingToast();
    onNavigate?.();
  };

  return (
    <>
      {mobileOpen && <div aria-hidden="true" onClick={onNavigate} className="fixed inset-0 z-40 bg-slate-500/20 backdrop-blur-[1px] md:hidden" />}
      <aside className={`${mobileOpen ? 'flex' : 'hidden'} fixed inset-y-0 left-0 z-50 h-screen w-72 shrink-0 flex-col border-r border-slate-200/80 bg-white text-slate-700 select-none md:sticky md:top-0 md:z-auto md:flex`}>
        {/* Brand Header */}
        <div className="h-16 flex items-center px-5 border-b border-slate-200/80 gap-3">
          <div className="min-w-0">
            <span className="block text-2xl font-extrabold tracking-tight leading-none bg-gradient-to-r from-[#6F2DBD] to-[#8A36A7] bg-clip-text text-transparent">Shikvya</span>
            <p className="text-[11px] font-medium leading-tight text-slate-500 mt-1">Master Skills. Ace Every Interview.</p>
          </div>
          <button type="button" aria-label="Close navigation menu" onClick={onNavigate} className="ml-auto rounded-lg p-2 text-slate-500 hover:bg-violet-50 hover:text-violet-700 md:hidden">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation List */}
        <div className="flex-1 overflow-y-auto px-4 py-5">
          {/* Overview Section */}
          <div className="px-3 pb-1.5 text-[13px] font-medium text-gray-400">
            Overview
          </div>
          <div className="space-y-0.5">
            {overviewItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.to}
                onClick={handleModuleClick}
                className={({ isActive }) => topLevelLinkClass(isActive)}
              >
                <item.icon strokeWidth={1.75} className="h-[18px] w-[18px] shrink-0" />
                <span>{item.name}</span>
              </NavLink>
            ))}
          </div>

          {/* Preparation Section */}
          <div className="px-3 pt-5 pb-1.5 text-[13px] font-medium text-gray-400">
            Preparation
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                triggerOnboardingToast();
                setMyLearningOpen((prev) => !prev);
              }}
              aria-expanded={myLearningOpen}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[15px] font-medium text-[#334155] transition-colors cursor-pointer ${isMyLearningChildActive
                ? ''
                : 'hover:bg-slate-100/80 hover:text-[#334155]'
                }`}
            >
              <span className="flex items-center gap-3">
                <BookOpenText strokeWidth={1.75} className="h-[18px] w-[18px] shrink-0" />
                <span>My Learning</span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${myLearningOpen ? 'rotate-180' : ''
                  }`}
              />
            </button>

            {myLearningOpen && (
              <div className="ml-5 my-1 pl-4 border-l border-slate-200 space-y-0.5">
                {myLearningSubItems.map((sub) =>
                  sub.disabled ? (
                    <span
                      key={sub.name}
                      aria-disabled="true"
                      title={`${sub.name} is currently disabled`}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[15px] font-medium text-slate-400 cursor-not-allowed opacity-75"
                    >
                      <span>{sub.name}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                        Disabled
                      </span>
                    </span>
                  ) : (
                    <NavLink
                      key={sub.name}
                      to={sub.to}
                      onClick={handleModuleClick}
                      className={({ isActive }) =>
                        `block px-2.5 py-1.5 rounded-lg text-[15px] font-medium text-[#334155] transition-colors ${isActive
                          ? 'cursor-default'
                          : 'cursor-pointer hover:bg-slate-100/80 hover:text-[#334155]'
                        }`
                      }
                    >
                      {sub.name}
                    </NavLink>
                  ),
                )}
              </div>
            )}

            {preparationBottomItems.map((item) =>
              item.disabled ? (
                <div
                  key={item.name}
                  aria-disabled="true"
                  title="Coming soon"
                  className="flex items-center gap-3 px-3 py-2 rounded-lg text-[15px] font-medium text-slate-400 opacity-60 cursor-not-allowed select-none"
                >
                  <item.icon strokeWidth={1.75} className="h-[18px] w-[18px] shrink-0" />
                  <span>{item.name}</span>
                </div>
              ) : (
                <NavLink
                  key={item.name}
                  to={item.to}
                  onClick={handleModuleClick}
                  className={({ isActive }) => topLevelLinkClass(isActive)}
                >
                  <item.icon strokeWidth={1.75} className="h-[18px] w-[18px] shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              )
            )}
          </div>

          {/* Administrator Section */}
          {(user?.role === 'administrator' || user?.role === 'content_manager') && (
            <div className="pt-5">
              <div className="px-4 pb-2 text-[11px] font-semibold uppercase tracking-wider text-violet-600 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                Management
              </div>
              <NavLink
                to="/admin"
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-full px-4 py-3 text-sm font-medium transition-all ${isActive
                    ? 'bg-gradient-to-r from-[#4d00ef] to-[#8952ff] text-white shadow-lg shadow-violet-500/20'
                    : 'text-[#17122f] hover:bg-violet-50 hover:text-violet-700'
                  }`
                }
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Admin Console</span>
              </NavLink>
            </div>
          )}
        </div>

        {/* User Footer Profile */}
        <div ref={userMenuRef} className="relative border-t border-violet-100 bg-white p-4">
          {showUserMenu && (
            <div className="absolute bottom-full left-4 right-4 mb-2 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-50">
              <Link
                to="/profile"
                onClick={() => {
                  setShowUserMenu(false);
                  onNavigate?.();
                }}
                className="flex items-center gap-2 px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                My Profile
              </Link>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  logout();
                }}
                className="w-full flex items-center gap-2 px-4 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors text-left"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowUserMenu((prev) => !prev)}
            aria-label={`Open account menu for ${user?.full_name || 'account'}`}
            aria-expanded={showUserMenu}
            className="w-full flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-slate-100/80 transition-colors text-left cursor-pointer"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F0FF] border border-violet-100">
              <img src="/Image.svg" alt="AAIRO" className="h-5 w-5 object-contain" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{formatCandidateDisplayName(user?.full_name)}</p>
              <p className="text-[11px] text-slate-500 truncate">{user?.email || ''}</p>
            </div>
            <ChevronsUpDown strokeWidth={1.75} className="h-4 w-4 shrink-0 text-slate-500" />
          </button>
        </div>
      </aside>
      {onboardingToastMounted && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2.5 rounded-xl border border-violet-200 bg-slate-900 px-5 py-3 text-sm font-medium text-white shadow-lg transition-all duration-300 ease-out ${onboardingToastVisible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'
            }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-violet-300" />
          <span>Complete your onboarding first</span>
        </div>
      )}
    </>
  );
};
