import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChevronDown, Clock3, ExternalLink, FileText, GraduationCap, PlayCircle, RefreshCw, Search, Sparkles, Trash2 } from 'lucide-react';
import { candidatesApi } from '../../api/candidates';
import { modulesApi } from '../../api/services';
import { useAuth } from '../../context/AuthContext';
import type { Module } from '../../types';
import { ModulesLoadingWorkspace } from '../../components/modules/ModulesLoadingWorkspace';

type TopicExploration = Awaited<ReturnType<typeof modulesApi.exploreTopic>>;
const LEGACY_STORAGE_KEY = 'aairo_explored_topics_v1';
const LEGACY_DISMISSED_KEY = 'aairo_dismissed_modules_v1';
const PAGE_SIZE = 20;

export function ModulesPage() {
  const { user } = useAuth();
  const userKey = user?.id || 'anon';
  const STORAGE_KEY = `aairo_explored_topics_v2_${userKey}`;
  const DISMISSED_KEY = `aairo_dismissed_modules_v2_${userKey}`;

  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [modules, setModules] = useState<Module[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingLesson, setSavingLesson] = useState('');
  const [broadTopic, setBroadTopic] = useState('');
  const [moduleSearch, setModuleSearch] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [exploringTopic, setExploringTopic] = useState(false);
  const [newlyGeneratedId, setNewlyGeneratedId] = useState<string | null>(null);
  const [topicError, setTopicError] = useState('');
  const [exploredTopics, setExploredTopics] = useState<TopicExploration[]>(() => {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      localStorage.removeItem(LEGACY_DISMISSED_KEY);
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as TopicExploration[]) : [];
    } catch {
      return [];
    }
  });
  const [dismissedModuleIds, setDismissedModuleIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(DISMISSED_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [profileTopics, setProfileTopics] = useState<string[]>([]);
  const [completedSubtopics, setCompletedSubtopics] = useState<Record<string, number[]>>({});
  const [activeResTab, setActiveResTab] = useState<Record<string, 'videos' | 'blogs' | 'courses'>>({});
  const requestedModuleId = searchParams.get('moduleId');
  const isFetchingRef = useRef(false);
  const selectedTopic = exploredTopics.find((t) => `topic:${t.broad_topic}` === selectedId) ?? null;
  const selected = !selectedTopic
    ? (modules.find((module) => module.id === (selectedId || requestedModuleId)) ?? null)
    : null;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(moduleSearch.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [moduleSearch]);

  const deleteTopic = (broadTopicName: string) => {
    const updated = exploredTopics.filter((t) => t.broad_topic !== broadTopicName);
    setExploredTopics(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated.slice(0, 10)));
    } catch {
      // ignore
    }
    if (selectedId === `topic:${broadTopicName}`) {
      setSelectedId('');
    }
  };

  const deleteModule = (moduleId: string) => {
    const nextDismissed = [...dismissedModuleIds, moduleId];
    setDismissedModuleIds(nextDismissed);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(nextDismissed));
    } catch {
      // ignore
    }
    const updated = modules.filter((m) => m.id !== moduleId);
    setModules(updated);
    if (selectedId === moduleId) {
      setSelectedId('');
    }
  };

  const filteredExploredTopics = exploredTopics.filter((t) =>
    t.broad_topic.toLowerCase().includes(debouncedSearch.toLowerCase())
  );
  const showCatalogModules = Boolean(debouncedSearch || statusFilter || requestedModuleId);
  const showSidebar = exploredTopics.length > 0 || showCatalogModules;
  const filteredModules = showCatalogModules ? modules.filter((m) => !dismissedModuleIds.includes(m.id)) : [];
  const hasMoreModules = showCatalogModules && modules.length >= limit;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(exploredTopics.slice(0, 10)));
    } catch {
      // ignore storage quota errors
    }
  }, [exploredTopics, STORAGE_KEY]);

  const loadModules = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setLoading(true);
    setError('');
    try {
      const [profileRes, modsRes] = await Promise.all([
        candidatesApi.getProfile().catch(() => null),
        modulesApi.listModules({
          q: debouncedSearch || undefined,
          status: statusFilter || undefined,
          limit,
          offset: 0,
        }).catch(() => []),
      ]);
      const availableMods = (modsRes ?? []).filter((m) => !dismissedModuleIds.includes(m.id));
      setModules(availableMods);

      const derived: string[] = [];
      if (profileRes?.target_role) derived.push(profileRes.target_role);
      for (const sk of profileRes?.key_skills ?? []) {
        if (sk && !derived.includes(sk)) derived.push(sk);
      }
      setProfileTopics(derived.slice(0, 8));

      if (requestedModuleId && availableMods?.some((m) => m.id === requestedModuleId)) {
        setSelectedId(requestedModuleId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Learning modules could not be loaded.');
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  }, [requestedModuleId, dismissedModuleIds, debouncedSearch, statusFilter, limit]);

  useEffect(() => { void loadModules(); }, [loadModules]);

  async function completeLesson(lessonId: string) {
    if (!selected) return;
    setSavingLesson(lessonId);
    setError('');
    try {
      const updated = await modulesApi.completeLesson(selected.id, lessonId);
      setModules((current) => current.map((module) => module.id === updated.id ? updated : module));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lesson progress could not be saved.');
    } finally {
      setSavingLesson('');
    }
  }

  async function startModule() {
    if (!selected) return;
    setError('');
    try {
      const updated = await modulesApi.enroll(selected.id);
      setModules((current) => current.map((module) => module.id === updated.id ? updated : module));
    } catch (err) { setError(err instanceof Error ? err.message : 'Module could not be started.'); }
  }

  async function handleExploreTopic(topicOverride?: string) {
    const target = (topicOverride ?? broadTopic).trim();
    if (target.length < 2) {
      setTopicError('Enter a broad topic (at least 2 characters) to break down into subtopics.');
      return;
    }
    setExploringTopic(true);
    setTopicError('');
    try {
      const data = await modulesApi.exploreTopic(target);
      if (data) {
        setExploredTopics((prev) => [
          data,
          ...prev.filter((t) => t.broad_topic.toLowerCase() !== data.broad_topic.toLowerCase()),
        ]);
        const genId = `topic:${data.broad_topic}`;
        setSelectedId(genId);
        setNewlyGeneratedId(genId);
        setTimeout(() => setNewlyGeneratedId(null), 2000);
        if (!topicOverride) setBroadTopic('');
      }
    } catch (err) {
      setTopicError(err instanceof Error ? err.message : 'Could not break down this topic right now.');
    } finally {
      setExploringTopic(false);
    }
  }

  function toggleSubtopicComplete(topicName: string, orderIndex: number) {
    setCompletedSubtopics((prev) => {
      const current = prev[topicName] ?? [];
      const next = current.includes(orderIndex)
        ? current.filter((i) => i !== orderIndex)
        : [...current, orderIndex];
      return { ...prev, [topicName]: next };
    });
  }

  return (
    <section className="space-y-6">
      <header>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Learning Modules</h1>
        <p className="mt-2 text-slate-600 sm:whitespace-nowrap xl:whitespace-normal">Continue published modules or explore any broad topic broken into subtopics with top-viewed videos, blogs, and courses.</p>
      </header>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleExploreTopic();
          }}
          className="flex flex-wrap items-center gap-2.5"
        >
          <input
            type="text"
            value={broadTopic}
            onChange={(e) => setBroadTopic(e.target.value)}
            placeholder="Enter a broad topic to learn (e.g. System Design, Generative AI, Kubernetes)..."
            aria-label="Broad topic"
            className="min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:ring-1 focus:ring-violet-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={exploringTopic}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {exploringTopic ? (
              <span className="inline-flex items-center">
                Generating
                <span className="ml-1 inline-flex space-x-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-bounce [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-bounce [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-bounce" />
                </span>
              </span>
            ) : (
              <span>Explore topic</span>
            )}
          </button>
        </form>
        {profileTopics.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-400">From your profile:</span>
            {profileTopics.map((topicName) => (
              <button
                key={topicName}
                type="button"
                onClick={() => void handleExploreTopic(topicName)}
                disabled={exploringTopic}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  selectedTopic?.broad_topic === topicName
                    ? 'bg-violet-100 text-violet-800 ring-1 ring-violet-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-violet-50 hover:text-violet-700'
                }`}
              >
                {topicName}
              </button>
            ))}
          </div>
        )}
      </div>

      {topicError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{topicError}</div>}
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
      {loading ? (
        <ModulesLoadingWorkspace />
      ) : (
        <div className={showSidebar ? 'grid gap-5 lg:grid-cols-[310px_minmax(0,1fr)] items-start' : ''}>
          {showSidebar && (
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
            <div className="space-y-2.5 mb-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={moduleSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setModuleSearch(val);
                    const next = new URLSearchParams(searchParams);
                    if (val.trim()) next.set('q', val.trim());
                    else next.delete('q');
                    setSearchParams(next, { replace: true });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setModuleSearch('');
                      const next = new URLSearchParams(searchParams);
                      next.delete('q');
                      setSearchParams(next, { replace: true });
                    }
                  }}
                  placeholder="Search modules..."
                  aria-label="Search modules"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 transition focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="relative inline-block">
                  <select
                    aria-label="Filter module status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="appearance-none rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-3 pr-8 text-xs font-medium text-slate-700 outline-none transition hover:border-slate-300 focus:border-violet-500 focus:bg-white focus:ring-1 focus:ring-violet-500 cursor-pointer"
                  >
                    <option value="">All statuses</option>
                    <option value="not_started">Not started</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                </div>
                <span className="text-[11px] font-medium text-slate-500">{filteredModules.length + filteredExploredTopics.length} shown</span>
              </div>
              {debouncedSearch.length >= 2 && (
                <button
                  type="button"
                  onClick={() => void handleExploreTopic(debouncedSearch)}
                  disabled={exploringTopic}
                  className="w-full rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                >
                  Explore “{debouncedSearch}” with AI
                </button>
              )}
            </div>
            <nav aria-label="Available learning modules" className="space-y-3 max-h-[680px] overflow-y-auto p-1">
              {filteredExploredTopics.map((topic) => {
                const isSelected = selectedTopic?.broad_topic === topic.broad_topic;
                const isNew = newlyGeneratedId === `topic:${topic.broad_topic}`;
                const doneCount = (completedSubtopics[topic.broad_topic] ?? []).length;
                const pct = topic.subtopics.length ? Math.round((doneCount / topic.subtopics.length) * 100) : 0;
                return (
                  <div
                    key={`topic:${topic.broad_topic}`}
                    onClick={() => setSelectedId(`topic:${topic.broad_topic}`)}
                    className={`group relative w-full cursor-pointer overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300 ease-out hover:border-fuchsia-200/70 hover:shadow-[0_12px_30px_-8px_rgba(168,85,247,0.18)] ${
                      isNew
                        ? 'animate-bulb-glow border-violet-500 bg-violet-50/90 ring-2 ring-violet-400'
                        : isSelected
                        ? 'border-fuchsia-200/80 bg-white shadow-[0_12px_28px_-8px_rgba(168,85,247,0.18)]'
                        : 'border-slate-200/70 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.03)]'
                    }`}
                  >
                    <div
                      className={`pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(232,121,249,0.22),_rgba(167,139,250,0.11)_48%,_transparent_76%)] transition-opacity duration-300 ease-out ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    />
                    <div className="relative z-10">
                      <div className="relative h-24 w-full overflow-hidden rounded-xl bg-[#070312]">
                        <img
                          src="/module-banner.png"
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 h-full w-full object-cover object-right transition-transform duration-500 ease-out group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070312] via-[#070312]/95 via-52% to-transparent" />
                        <div className="relative z-10 flex h-full w-[68%] flex-col justify-between p-2.5 text-white">
                          <span className="inline-flex w-fit items-center rounded-full bg-violet-500/20 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-violet-200 ring-1 ring-inset ring-violet-400/30">
                            {topic.ai_generated ? 'AI Topic' : 'Topic'}
                          </span>
                          <p className="line-clamp-2 text-xs font-bold leading-snug text-white drop-shadow-xs">
                            {topic.broad_topic}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteTopic(topic.broad_topic);
                          }}
                          className="absolute right-2 top-2 z-20 rounded-md bg-black/40 p-1 text-slate-200 opacity-75 backdrop-blur-xs transition hover:bg-rose-600 hover:text-white hover:opacity-100 group-hover:opacity-100"
                          title="Delete module"
                          aria-label={`Delete ${topic.broad_topic}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="mt-3 block font-bold leading-snug text-slate-900">{topic.broad_topic}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{topic.ai_generated ? 'AI Topic' : 'Topic'} · {topic.subtopics.length} subtopics</span>
                      <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-slate-200/90 transition-colors duration-300 group-hover:bg-violet-200/70">
                        <span className="block h-full rounded-full bg-violet-600 transition-all duration-300" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="mt-1 block text-[11px] font-medium text-slate-600">{pct}% complete</span>

                      <div
                        className={`relative mt-3 inline-flex w-full items-center justify-center gap-1.5 overflow-hidden rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors duration-300 ${
                          isSelected
                            ? 'text-white shadow-md shadow-violet-500/25'
                            : 'text-violet-600 group-hover:text-white group-hover:shadow-md group-hover:shadow-violet-500/25'
                        }`}
                      >
                        <span
                          className={`pointer-events-none absolute inset-0 bg-gradient-to-r from-[#6d28d9] to-[#8b5cf6] transition-opacity duration-300 ease-out ${
                            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        />
                        <Sparkles className="relative z-10 h-3.5 w-3.5 transition-transform duration-300 group-hover:scale-110" />
                        <span className="relative z-10">{pct > 0 ? 'Continue' : 'Start Module'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredModules.map((module) => {
                const isSelected = selected?.id === module.id;
                const pct = Math.round(module.completion_percentage);
                return (
                  <div
                    key={module.id}
                    onClick={() => setSelectedId(module.id)}
                    className={`group relative w-full cursor-pointer overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-violet-300/70 hover:shadow-[0_14px_34px_-10px_rgba(124,58,237,0.22)] ${
                      isSelected
                        ? 'border-violet-300/90 bg-white shadow-[0_12px_28px_-10px_rgba(124,58,237,0.2)]'
                        : 'border-slate-200/80 bg-white shadow-2xs'
                    }`}
                  >
                    <div
                      className={`pointer-events-none absolute inset-0 bg-gradient-to-b from-[#f3e8ff]/90 via-[#faf5ff]/60 to-white transition-opacity duration-300 ease-out ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    />
                    <div className="relative z-10">
                      <div className="relative h-24 w-full overflow-hidden rounded-xl bg-[#070312]">
                        <img
                          src="/module-banner.png"
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 h-full w-full object-cover object-right transition-all duration-500 ease-out group-hover:scale-110 group-hover:brightness-110"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070312] via-[#070312]/95 via-52% to-transparent" />
                        <div className="relative z-10 flex h-full w-[68%] flex-col justify-between p-2.5 text-white">
                          <span className="inline-flex w-fit items-center rounded-full bg-violet-500/20 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-violet-200 ring-1 ring-inset ring-violet-400/30">
                            {module.difficulty || 'Module'}
                          </span>
                          <p className="line-clamp-2 text-xs font-bold leading-snug text-white drop-shadow-xs">
                            {module.title}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteModule(module.id);
                          }}
                          className="absolute right-2 top-2 z-20 rounded-md bg-black/40 p-1 text-slate-200 opacity-75 backdrop-blur-xs transition hover:bg-rose-600 hover:text-white hover:opacity-100 group-hover:opacity-100"
                          title="Delete module"
                          aria-label={`Delete ${module.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="mt-3 block font-bold leading-snug text-slate-900">{module.title}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{module.difficulty} · {module.lessons.length} lessons</span>
                      <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-slate-200/90 transition-colors duration-300 group-hover:bg-violet-200/70">
                        <span className="block h-full rounded-full bg-violet-600 transition-all duration-300" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="mt-1 block text-[11px] font-medium text-slate-600">{pct}% complete</span>

                      <div
                        className={`relative mt-3 inline-flex w-full items-center justify-center gap-1.5 overflow-hidden rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors duration-300 ${
                          isSelected
                            ? 'text-white shadow-md shadow-violet-500/25'
                            : 'text-violet-600 group-hover:text-white group-hover:shadow-md group-hover:shadow-violet-500/25'
                        }`}
                      >
                        <span
                          className={`pointer-events-none absolute inset-0 bg-gradient-to-r from-[#6d28d9] to-[#8b5cf6] transition-opacity duration-300 ease-out ${
                            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        />
                        <Sparkles className="relative z-10 h-3.5 w-3.5 transition-transform duration-300 group-hover:scale-110" />
                        <span className="relative z-10">{pct > 0 ? 'Continue' : 'Start Module'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredExploredTopics.length === 0 && filteredModules.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs leading-5 text-slate-500">
                  {debouncedSearch || statusFilter
                    ? 'No modules match your current search or filter.'
                    : 'Search above or explore a topic to see modules here.'}
                </div>
              )}
              {hasMoreModules && (
                <button
                  type="button"
                  onClick={() => setLimit((prev) => prev + PAGE_SIZE)}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Load more
                </button>
              )}
            </nav>
            </div>
          )}
          {selectedTopic ? (
            <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-violet-700">{selectedTopic.target_role} · {selectedTopic.ai_generated ? 'AI Breakdown' : 'Structured Breakdown'}</p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900">{selectedTopic.broad_topic}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                    <Clock3 className="h-3.5 w-3.5" />
                    {selectedTopic.subtopics.length} subtopics · ~{selectedTopic.subtopics.reduce((acc, s) => acc + s.estimated_minutes, 0)} min
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Regenerate the breakdown for "${selectedTopic.broad_topic}"?`)) {
                        void handleExploreTopic(selectedTopic.broad_topic);
                      }
                    }}
                    disabled={exploringTopic}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Regenerate breakdown
                  </button>
                </div>
              </div>
              <p className="mt-3 leading-6 text-slate-600">{selectedTopic.overview}</p>
              <div className="mt-6 space-y-3">
                {selectedTopic.subtopics.map((sub) => {
                  const isDone = (completedSubtopics[selectedTopic.broad_topic] ?? []).includes(sub.order_index);
                  return (
                    <section key={sub.order_index} className="rounded-lg border border-slate-200 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Subtopic {sub.order_index} · {sub.estimated_minutes} min</p>
                          <h3 className="mt-1 font-semibold text-slate-900">{sub.title}</h3>
                        </div>
                        {isDone ? (
                          <button type="button" onClick={() => toggleSubtopicComplete(selectedTopic.broad_topic, sub.order_index)} className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" />Completed
                          </button>
                        ) : (
                          <button type="button" onClick={() => toggleSubtopicComplete(selectedTopic.broad_topic, sub.order_index)} className="rounded-lg border border-violet-700 px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">
                            Mark complete
                          </button>
                        )}
                      </div>
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{sub.summary}</p>
                      {sub.key_concepts.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {sub.key_concepts.map((kc) => (
                            <span key={kc} className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{kc}</span>
                          ))}
                        </div>
                      )}
                      <div className="mt-4 border-t border-slate-100 pt-3">
                        {(() => {
                          const tabKey = `${selectedTopic.broad_topic}:${sub.order_index}`;
                          const activeTab = activeResTab[tabKey] ?? 'videos';
                          return (
                            <>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setActiveResTab((prev) => ({ ...prev, [tabKey]: 'videos' }))}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                    activeTab === 'videos'
                                      ? 'bg-violet-100 text-violet-800'
                                      : 'text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  <PlayCircle className="h-3.5 w-3.5" />
                                  <span>Top Videos ({sub.videos.length})</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveResTab((prev) => ({ ...prev, [tabKey]: 'blogs' }))}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                    activeTab === 'blogs'
                                      ? 'bg-violet-100 text-violet-800'
                                      : 'text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  <span>Blogs & Articles ({sub.blogs.length})</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveResTab((prev) => ({ ...prev, [tabKey]: 'courses' }))}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                    activeTab === 'courses'
                                      ? 'bg-violet-100 text-violet-800'
                                      : 'text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  <GraduationCap className="h-3.5 w-3.5" />
                                  <span>Courses ({sub.courses.length})</span>
                                </button>
                              </div>

                              <div className="mt-2.5 space-y-1.5">
                                {activeTab === 'videos' && sub.videos.map((v, i) => (
                                  <a
                                    key={`vid-${i}`}
                                    href={v.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs transition hover:border-violet-200 hover:bg-violet-50/40"
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-800">
                                        {i + 1}
                                      </span>
                                      <span className="truncate font-medium text-slate-900">{v.title}</span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-2 text-slate-500">
                                      <span>{v.source}</span>
                                      {v.metadata && (
                                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
                                          {v.metadata}
                                        </span>
                                      )}
                                      <ExternalLink className="h-3.5 w-3.5 text-violet-700" />
                                    </span>
                                  </a>
                                ))}

                                {activeTab === 'blogs' && sub.blogs.map((b, i) => (
                                  <a
                                    key={`blog-${i}`}
                                    href={b.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs transition hover:border-violet-200 hover:bg-violet-50/40"
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <FileText className="h-3.5 w-3.5 shrink-0 text-violet-700" />
                                      <span className="truncate font-medium text-slate-900">{b.title}</span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-2 text-slate-500">
                                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
                                        {b.source}{b.metadata ? ` · ${b.metadata}` : ''}
                                      </span>
                                      <ExternalLink className="h-3.5 w-3.5 text-violet-700" />
                                    </span>
                                  </a>
                                ))}

                                {activeTab === 'courses' && sub.courses.map((c, i) => (
                                  <a
                                    key={`course-${i}`}
                                    href={c.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs transition hover:border-violet-200 hover:bg-violet-50/40"
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <GraduationCap className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                                      <span className="truncate font-medium text-slate-900">{c.title}</span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-2 text-slate-500">
                                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
                                        {c.source}
                                      </span>
                                      <ExternalLink className="h-3.5 w-3.5 text-violet-700" />
                                    </span>
                                  </a>
                                ))}
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </section>
                  );
                })}
              </div>
            </article>
          ) : selected ? (
            <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-medium text-violet-700">{selected.difficulty}</p><h2 className="mt-1 text-2xl font-bold text-slate-900">{selected.title}</h2></div><span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-700"><Clock3 className="h-3.5 w-3.5" />{selected.duration_minutes} min</span></div>
              <p className="mt-3 leading-6 text-slate-600">{selected.description}</p>
              {selected.progress_status === 'not_started' && <button type="button" onClick={() => void startModule()} className="mt-4 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white">Start module</button>}
              <div className="mt-6 space-y-3">{selected.lessons.map((lesson, index) => {
                const completed = selected.completed_lesson_ids?.includes(lesson.id) ?? false;
                return <section key={lesson.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Lesson {index + 1} · {lesson.duration_minutes} min</p><h3 className="mt-1 font-semibold text-slate-900">{lesson.title}</h3></div>
                  {completed ? <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700"><CheckCircle2 className="h-4 w-4" />Completed</span> : <button type="button" disabled={!!savingLesson} onClick={() => void completeLesson(lesson.id)} className="rounded-lg border border-violet-700 px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-50">{savingLesson === lesson.id ? 'Saving…' : 'Mark complete'}</button>}</div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{lesson.content}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs">
                    <button
                      type="button"
                      disabled={exploringTopic}
                      onClick={() => void handleExploreTopic(lesson.title)}
                      className="inline-flex items-center gap-1.5 font-semibold text-violet-700 hover:text-violet-900 hover:underline disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Explore live videos, blogs & courses for this lesson</span>
                    </button>
                  </div>
                </section>;
              })}</div>
            </article>
          ) : (
            <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-b from-violet-50/30 via-white to-white p-10 sm:p-14 text-center shadow-xs">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-700 shadow-sm">
                <Sparkles className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-xl font-bold tracking-tight text-slate-900">Generate Your Custom Learning Module</h2>
              <p className="mx-auto mt-2 max-w-lg text-xs sm:text-sm text-slate-600 leading-relaxed">
                Enter any topic, skill, or role above (e.g., <span className="font-semibold text-violet-700">System Design</span>, <span className="font-semibold text-violet-700">Docker & Kubernetes</span>, <span className="font-semibold text-violet-700">Microservices Architecture</span>) or click one of your profile competencies to generate your interactive learning module with video lectures, courses, and documentation.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
