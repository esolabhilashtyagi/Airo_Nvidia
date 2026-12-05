import React, { useEffect, useState } from 'react';
import { Search, Bell, Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../api/client';
import { systemApi } from '../../api/services';
import { formatCandidateDisplayName } from '../../utils/nameFormatter';

export const Navbar: React.FC<{ onMenuClick?: () => void }> = ({ onMenuClick }) => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [industryName, setIndustryName] = useState<string>('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; is_read: boolean; link_url?: string | null }>>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState('');

  useEffect(() => {
    const inlineName = (profile as { industry?: { name?: string } } | null)?.industry?.name;
    if (inlineName) {
      setIndustryName(inlineName);
      return;
    }
    if (!profile?.industry_id) {
      setIndustryName('');
      return;
    }
    let mounted = true;
    apiClient<Array<{ id: string; name: string }>>('/industries')
      .then((list) => {
        if (!mounted || !Array.isArray(list)) return;
        const match = list.find((item) => item.id === profile.industry_id);
        if (match?.name) setIndustryName(match.name);
      })
      .catch(() => {
        // ignore industry lookup failure
      });
    return () => {
      mounted = false;
    };
  }, [profile]);

  const openNotifications = async () => {
    const opening = !showNotifications;
    setShowNotifications(opening);
    if (!opening) return;

    setNotificationsLoading(true);
    setNotificationsError('');
    try {
      setNotifications(await systemApi.getNotifications());
    } catch (caught) {
      setNotificationsError(caught instanceof Error ? caught.message : 'Notifications could not be loaded.');
    } finally {
      setNotificationsLoading(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-slate-200/80 bg-white">
      <div className="flex h-full w-full items-center justify-between gap-2 px-3 sm:gap-4 sm:px-4">
        {/* Search Input */}
        <button type="button" aria-label="Open navigation menu" onClick={onMenuClick} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"><Menu className="h-5 w-5" /></button>
        <form className="flex min-w-0 flex-1 items-center gap-3 sm:max-w-96" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); const search = String(form.get('search') || '').trim(); if (search) navigate(`/question-bank?search=${encodeURIComponent(search)}`); }}>
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              name="search"
              placeholder="Search questions, topics, roadmaps..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#8A36A7]/20 focus:border-[#8A36A7] text-slate-800 placeholder-slate-400"
            />
          </div>
        </form>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          {/* Active Industry / Target Role Badge */}
          {profile?.target_role && (
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1 bg-violet-50 text-violet-700 rounded-full border border-violet-200/80 text-xs">
              <span className="w-2 h-2 rounded-full bg-violet-500 animate-pulse shrink-0" />
              <span className="text-violet-600 font-medium">Target Role:</span>
              <span className="font-semibold text-violet-900">{profile.target_role}</span>
              {industryName && (
                <span className="text-violet-600 font-medium">· {industryName}</span>
              )}
            </div>
          )}

          {/* Notifications Bell */}
          <div className="relative">
            <button
              onClick={() => void openNotifications()}
              className="p-2 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 relative transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-slate-200 p-4 z-50">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <span className="text-sm font-semibold text-slate-900">Notifications</span>
                  <span className="text-xs text-violet-600 font-medium">{notifications.filter(item => !item.is_read).length} unread</span>
                </div>
                {notificationsLoading ? <p role="status" className="py-4 text-xs text-slate-500">Loading notifications…</p> : notificationsError ? <p role="alert" className="py-4 text-xs text-rose-700">{notificationsError}</p> : notifications.length ? <div className="max-h-80 divide-y overflow-y-auto">{notifications.map(item => <button key={item.id} className="block w-full py-3 text-left" onClick={() => { if (!item.is_read) void systemApi.markNotificationRead(item.id).then(() => setNotifications(rows => rows.map(row => row.id === item.id ? { ...row, is_read: true } : row))).catch((caught) => setNotificationsError(caught instanceof Error ? caught.message : 'Notification could not be marked as read.')); if (item.link_url) navigate(item.link_url); setShowNotifications(false); }}><span className="block text-xs font-semibold text-slate-900">{item.title}</span><span className="mt-1 block text-xs text-slate-600">{item.message}</span></button>)}</div> : <p className="py-4 text-xs text-slate-500">No notifications yet.</p>}
              </div>
            )}
          </div>

          {/* Candidate Name */}
          <span className="truncate max-w-[240px] text-xs font-semibold text-slate-800">
            {formatCandidateDisplayName(user?.full_name)}
          </span>
        </div>
      </div>
    </header>
  );
};
