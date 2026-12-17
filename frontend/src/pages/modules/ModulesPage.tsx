import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChevronDown, Clock3, ExternalLink, FileText, GraduationCap, PlayCircle, RefreshCw, Search, Sparkles, Trash2 } from 'lucide-react';
import { candidatesApi } from '../../api/candidates';
import { modulesApi } from '../../api/services';
import { useAuth } from '../../context/AuthContext';
import type { Module } from '../../types';
import { ModulesLoadingWorkspace } from '../../components/modules/ModulesLoadingWorkspace';
import { getModuleThumbnail } from '../../utils/moduleThumbnail';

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
  const initialExploreTopic = searchParams.get('explore') ?? '';
  const [modules, setModules] = useState<Module[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingLesson, setSavingLesson] = useState('');
  const [broadTopic, setBroadTopic] = useState(initialExploreTopic);
  const [subtopicCount, setSubtopicCount] = useState<number>(5);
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
  const COMPLETED_KEY = `aairo_completed_subtopics_v2_${userKey}`;
  const [completedSubtopics, setCompletedSubtopics] = useState<Record<string, number[]>>(() => {
    try {
      const saved = localStorage.getItem(COMPLETED_KEY);
      return saved ? (JSON.parse(saved) as Record<string, number[]>) : {};
    } catch {
      return {};
    }
  });
  const [activeResTab, setActiveResTab] = useState<Record<string, 'videos' | 'blogs' | 'courses'>>({});
  const loadedStorageKeyRef = useRef<string | null>(null);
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated.slice(0, 50)));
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
  const showCatalogModules = true;
  const showSidebar = true;
  const filteredModules = modules.filter((m) => {
    if (dismissedModuleIds.includes(m.id)) return false;
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      const matchesText =
        m.title.toLowerCase().includes(q) ||
        (m.description ?? '').toLowerCase().includes(q);
      if (!matchesText) return false;
    }
    if (statusFilter) {
      const pct = Math.round(m.completion_percentage);
      const isCompleted = pct >= 100 || m.progress_status === 'completed';
      const isNotStarted = pct === 0 && m.progress_status !== 'completed' && m.progress_status !== 'in_progress';
      if (statusFilter === 'completed' && !isCompleted) return false;
      if (statusFilter === 'not_started' && !isNotStarted) return false;
      if (statusFilter === 'in_progress' && (isCompleted || isNotStarted)) return false;
    }
    return true;
  });
  const hasMoreModules = modules.length >= limit;

  // Re-hydrate user-scoped storage when auth user loads/changes (prevents anon->userKey from wiping saved topics)
  useEffect(() => {
    try {
      const savedUserTopics = localStorage.getItem(STORAGE_KEY);
      const parsedUserTopics: TopicExploration[] = savedUserTopics ? JSON.parse(savedUserTopics) : [];
      let mergedTopics = parsedUserTopics;

      if (userKey !== 'anon') {
        const anonRaw = localStorage.getItem('aairo_explored_topics_v2_anon');
        if (anonRaw) {
          const anonTopics: TopicExploration[] = JSON.parse(anonRaw);
          if (Array.isArray(anonTopics) && anonTopics.length > 0) {
            const seen = new Set(mergedTopics.map((t) => t.broad_topic.toLowerCase()));
            const extra = anonTopics.filter((t) => !seen.has(t.broad_topic.toLowerCase()));
            if (extra.length > 0) {
              mergedTopics = [...mergedTopics, ...extra].slice(0, 50);
              localStorage.setItem(STORAGE_KEY, JSON.stringify(mergedTopics));
            }
            localStorage.removeItem('aairo_explored_topics_v2_anon');
          }
        }
      }

      setExploredTopics(mergedTopics);

      const savedDismissed = localStorage.getItem(DISMISSED_KEY);
      setDismissedModuleIds(savedDismissed ? (JSON.parse(savedDismissed) as string[]) : []);

      const savedCompleted = localStorage.getItem(COMPLETED_KEY);
      setCompletedSubtopics(savedCompleted ? (JSON.parse(savedCompleted) as Record<string, number[]>) : {});
    } catch {
      // ignore storage errors
    } finally {
      loadedStorageKeyRef.current = STORAGE_KEY;
    }
  }, [STORAGE_KEY, DISMISSED_KEY, COMPLETED_KEY, userKey]);

  useEffect(() => {
    if (loadedStorageKeyRef.current !== STORAGE_KEY) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(exploredTopics.slice(0, 50)));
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
      const data = await modulesApi.exploreTopic(target, subtopicCount);
      if (data) {
        setExploredTopics((prev) => [
          data,
          ...prev.filter((t) => t.broad_topic.toLowerCase() !== data.broad_topic.toLowerCase()),
        ]);
        const genId = `topic:${data.broad_topic}`;
        const isRegeneratingOpen = Boolean(
          selectedTopic && selectedTopic.broad_topic.toLowerCase() === data.broad_topic.toLowerCase()
        );
        setSelectedId(isRegeneratingOpen ? genId : '');
        setNewlyGeneratedId(genId);
        setTimeout(() => setNewlyGeneratedId(null), 4000);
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
      const updated = { ...prev, [topicName]: next };
      try {
        localStorage.setItem(COMPLETED_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage quota errors
      }
      return updated;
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
            className="min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#8A36A7] focus:bg-white focus:ring-1 focus:ring-[#8A36A7] focus:outline-none"
          />
          <div className="relative inline-block">
            <select
              value={subtopicCount}
              onChange={(e) => setSubtopicCount(Number(e.target.value))}
              aria-label="Number of subtopics"
              className="appearance-none rounded-lg border border-slate-200 bg-slate-50 py-2 pl-3.5 pr-9 text-sm text-slate-800 focus:border-[#8A36A7] focus:bg-white focus:ring-1 focus:ring-[#8A36A7] focus:outline-none cursor-pointer"
            >
              <option value={3}>3 subtopics</option>
              <option value={5}>5 subtopics</option>
              <option value={7}>7 subtopics</option>
              <option value={10}>10 subtopics</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          </div>
          <button
            type="submit"
            disabled={exploringTopic}
            className="inline-flex items-center gap-2 rounded-lg bg-[#8A36A7] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#752b91] disabled:opacity-50"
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
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${selectedTopic?.broad_topic === topicName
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
      ) : (() => {
        const hasSelection = Boolean(selectedTopic || selected);
        return (
          <div className={showSidebar && hasSelection ? 'grid gap-5 lg:grid-cols-[290px_minmax(0,780px)] items-start' : ''}>
            {showSidebar && (
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <div className="space-y-2.5 mb-4">
                  {hasSelection && (
                    <button
                      type="button"
                      onClick={() => setSelectedId('')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-purple-300 hover:bg-[#FAF5FF] hover:text-[#8A36A7]"
                    >
                      <span>← All modules</span>
                    </button>
                  )}
                  <div className={hasSelection ? 'space-y-2.5' : 'flex flex-col gap-2.5 sm:flex-row sm:items-center'}>
                    <div className={hasSelection ? 'relative' : 'relative flex-1'}>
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 transition focus:border-[#8A36A7] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#8A36A7]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="relative inline-block">
                        <select
                          aria-label="Filter module status"
                          value={statusFilter}
                          onChange={(e) => setStatusFilter(e.target.value)}
                          className="appearance-none rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-3 pr-8 text-xs font-medium text-slate-700 outline-none transition hover:border-slate-300 focus:border-[#8A36A7] focus:bg-white focus:ring-1 focus:ring-[#8A36A7] cursor-pointer"
                        >
                          <option value="">All statuses</option>
                          <option value="not_started">Not started</option>
                          <option value="in_progress">In progress</option>
                          <option value="completed">Completed</option>
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">{filteredModules.length + filteredExploredTopics.length} shown</span>
                    </div>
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
            <nav
              aria-label="Available learning modules"
              className={hasSelection ? 'space-y-5 max-h-[680px] overflow-y-auto p-1' : 'space-y-6 p-1'}
            >
              {(() => {
                const getTopicPct = (topic: TopicExploration) => {
                  const doneCount = (completedSubtopics[topic.broad_topic] ?? []).length;
                  return topic.subtopics.length ? Math.round((doneCount / topic.subtopics.length) * 100) : 0;
                };
                const notDoneTopics = filteredExploredTopics.filter((t) => getTopicPct(t) < 100);
                const doneTopics = filteredExploredTopics.filter((t) => getTopicPct(t) >= 100);
                const notDoneModules = filteredModules.filter(
                  (m) => Math.round(m.completion_percentage) < 100 && m.progress_status !== 'completed'
                );
                const doneModules = filteredModules.filter(
                  (m) => Math.round(m.completion_percentage) >= 100 || m.progress_status === 'completed'
                );

                const renderTopicCard = (topic: TopicExploration) => {
                  const isSelected = selectedTopic?.broad_topic === topic.broad_topic;
                  const isNew = newlyGeneratedId === `topic:${topic.broad_topic}`;
                  const pct = getTopicPct(topic);
                  const isDone = pct >= 100;
                  return (
                    <div
                      key={`topic:${topic.broad_topic}`}
                      onClick={() => setSelectedId(`topic:${topic.broad_topic}`)}
                      className={`group relative w-full cursor-pointer overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300 ease-out hover:border-purple-200/90 hover:shadow-[0_12px_32px_-8px_rgba(126,34,206,0.22)] ${
                        isNew
                          ? 'animate-pulse border-[#8A36A7] bg-[#FAF5FF] ring-2 ring-[#8A36A7] shadow-[0_0_24px_rgba(138,54,167,0.35)]'
                          : isSelected
                          ? 'border-purple-200/90 bg-white shadow-[0_12px_32px_-8px_rgba(126,34,206,0.22)]'
                          : 'border-slate-200/70 bg-[#F3F4F6] shadow-[0_4px_20px_rgba(15,23,42,0.035)]'
                      }`}
                    >
                      <div
                        className={`pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(232,121,249,0.22),_rgba(167,139,250,0.12)_50%,_#fdfaff_100%)] transition-opacity duration-300 ease-out ${isSelected || isNew ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                      />
                      <div className="relative z-10">
                        <div className={`relative w-full overflow-hidden rounded-xl bg-[#0a0b0d] ${hasSelection ? 'h-28' : 'h-32'}`}>
                          <img
                            src={getModuleThumbnail(topic.broad_topic)}
                            alt={topic.broad_topic}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = '/module-banner.png';
                            }}
                            className={`absolute inset-0 h-full w-full origin-center object-contain object-center transition-transform duration-500 ease-out ${isSelected ? 'scale-110' : 'group-hover:scale-110'
                              }`}
                          />
                              {isNew && (
                                <span className="absolute left-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-[#8A36A7] px-2.5 py-0.5 text-[10px] font-bold text-white shadow-md animate-bounce">
                                  <Sparkles className="h-3 w-3" /> Just Created
                                </span>
                              )}
                              {!isNew && isDone && (
                                <span className="absolute left-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                                  <CheckCircle2 className="h-3 w-3" /> Completed
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteTopic(topic.broad_topic);
                                }}
                                className="pointer-events-none absolute right-2 top-2 z-20 rounded-md bg-black/55 p-1.5 text-slate-100 opacity-0 backdrop-blur-xs transition-all duration-200 hover:bg-rose-600 hover:text-white group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100"
                                title="Delete module"
                                aria-label={`Delete ${topic.broad_topic}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <span className="mt-3 block font-bold leading-snug text-slate-900">{topic.broad_topic}</span>
                            <span className="mt-0.5 block text-xs text-slate-500">{topic.ai_generated ? 'AI Topic' : 'Topic'} · {topic.subtopics.length} subtopics</span>
                            <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-slate-200/90 transition-colors duration-300 group-hover:bg-violet-200/70">
                              <span className="block h-full rounded-full bg-[#6F2DBD] transition-all duration-300" style={{ width: `${pct}%` }} />
                            </span>
                            <span className="mt-1 block text-[11px] font-medium text-slate-600">{pct}% complete</span>

                            <div
                              className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 ease-out ${isSelected
                                ? 'bg-[#8A36A7] text-white shadow-md shadow-purple-500/25'
                                : 'bg-transparent text-[#8A36A7] group-hover:bg-[#8A36A7] group-hover:text-white group-hover:shadow-md group-hover:shadow-purple-500/25'
                                }`}
                            >
                              <Sparkles className="h-3.5 w-3.5 transition-all duration-300 ease-out" />
                              <span>{isDone ? 'Review Module' : pct > 0 ? 'Continue' : 'Start Module'}</span>
                            </div>
                          </div>
                        </div>
                      );
                    };

                const renderModuleCard = (module: Module) => {
                  const isSelected = selected?.id === module.id;
                  const pct = Math.round(module.completion_percentage);
                  const isDone = pct >= 100 || module.progress_status === 'completed';
                  return (
                    <div
                      key={module.id}
                      onClick={() => setSelectedId(module.id)}
                      className={`group relative w-full cursor-pointer overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300 ease-out hover:border-purple-200/90 hover:shadow-[0_12px_32px_-8px_rgba(126,34,206,0.22)] ${
                        isSelected
                          ? 'border-purple-200/90 bg-white shadow-[0_12px_32px_-8px_rgba(126,34,206,0.22)]'
                          : 'border-slate-200/70 bg-[#F3F4F6] shadow-[0_4px_20px_rgba(15,23,42,0.035)]'
                      }`}
                    >
                      <div
                        className={`pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(232,121,249,0.22),_rgba(167,139,250,0.12)_50%,_#fdfaff_100%)] transition-opacity duration-300 ease-out ${
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      />
                      <div className="relative z-10">
                        <div className={`relative w-full overflow-hidden rounded-xl bg-[#0a0b0d] ${hasSelection ? 'h-28' : 'h-32'}`}>
                          <img
                            src={getModuleThumbnail(module.title)}
                            alt={module.title}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = '/module-banner.png';
                            }}
                            className={`absolute inset-0 h-full w-full origin-center object-contain object-center transition-transform duration-500 ease-out ${
                              isSelected ? 'scale-110' : 'group-hover:scale-110'
                            }`}
                          />
                          {isDone && (
                            <span className="absolute left-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                              <CheckCircle2 className="h-3 w-3" /> Completed
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteModule(module.id);
                            }}
                            className="pointer-events-none absolute right-2 top-2 z-20 rounded-md bg-black/55 p-1.5 text-slate-100 opacity-0 backdrop-blur-xs transition-all duration-200 hover:bg-rose-600 hover:text-white group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100"
                            title="Delete module"
                            aria-label={`Delete ${module.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <span className="mt-3 block font-bold leading-snug text-slate-900">{module.title}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">{module.difficulty} · {module.lessons.length} lessons</span>
                        <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-slate-200/90 transition-colors duration-300 group-hover:bg-violet-200/70">
                          <span className="block h-full rounded-full bg-[#6F2DBD] transition-all duration-300" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="mt-1 block text-[11px] font-medium text-slate-600">{pct}% complete</span>

                            <div
                              className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 ease-out ${isSelected
                                ? 'bg-[#8A36A7] text-white shadow-md shadow-purple-500/25'
                                : 'bg-transparent text-[#8A36A7] group-hover:bg-[#8A36A7] group-hover:text-white group-hover:shadow-md group-hover:shadow-purple-500/25'
                                }`}
                            >
                              <Sparkles className="h-3.5 w-3.5 transition-all duration-300 ease-out" />
                              <span>{isDone ? 'Review Module' : pct > 0 ? 'Continue' : 'Start Module'}</span>
                            </div>
                          </div>
                        </div>
                      );
                    };

                const gridClass = hasSelection
                  ? 'space-y-3'
                  : 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

                    return !hasSelection ? (
                      <div className={gridClass}>
                        {notDoneTopics.map(renderTopicCard)}
                        {notDoneModules.map(renderModuleCard)}
                        {doneTopics.map(renderTopicCard)}
                        {doneModules.map(renderModuleCard)}
                      </div>
                    ) : (
                      <>
                        {(notDoneTopics.length > 0 || notDoneModules.length > 0) && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between px-0.5">
                              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                In Progress &amp; Not Done ({notDoneTopics.length + notDoneModules.length})
                              </h2>
                            </div>
                            <div className={gridClass}>
                              {notDoneTopics.map(renderTopicCard)}
                              {notDoneModules.map(renderModuleCard)}
                            </div>
                          </div>
                        )}

                        {(doneTopics.length > 0 || doneModules.length > 0) && (
                          <div className="space-y-3 border-t border-slate-200/80 pt-5">
                            <div className="flex items-center gap-1.5 px-0.5">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                                Completed ({doneTopics.length + doneModules.length})
                              </h2>
                            </div>
                            <div className={gridClass}>
                              {doneTopics.map(renderTopicCard)}
                              {doneModules.map(renderModuleCard)}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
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
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${activeTab === 'videos'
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
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${activeTab === 'blogs'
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
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${activeTab === 'courses'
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
            ) : !showSidebar ? (
              <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-b from-violet-50/30 via-white to-white p-10 sm:p-14 text-center shadow-xs">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-700 shadow-sm">
                  <Sparkles className="h-7 w-7" />
                </div>
                <h2 className="mt-4 text-xl font-bold tracking-tight text-slate-900">Generate Your Custom Learning Module</h2>
                <p className="mx-auto mt-2 max-w-lg text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Enter any topic, skill, or role above (e.g., <span className="font-semibold text-violet-700">System Design</span>, <span className="font-semibold text-violet-700">Docker & Kubernetes</span>, <span className="font-semibold text-violet-700">Microservices Architecture</span>) or click one of your profile competencies to generate your interactive learning module with video lectures, courses, and documentation.
                </p>
              </div>
            ) : null}
          </div>
        );
      })()}
    </section>
  );
}
