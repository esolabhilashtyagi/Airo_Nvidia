import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bot,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  ClipboardCopy,
  Compass,
  ExternalLink,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Undo2,
  Video,
  FileText,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { coachApi, modulesApi } from '../../api/services';
import type { Roadmap } from '../../types';
import { CoachLoadingWorkspace } from '../../components/coach/CoachLoadingWorkspace';
import { useAuth } from '../../context/AuthContext';

type SkillGap = Awaited<ReturnType<typeof coachApi.getSkillGap>>;
type Conversation = Awaited<ReturnType<typeof coachApi.getConversation>>;

type MessageTone = 'onBrand' | 'onSurface';

function formatInline(text: string, tone: MessageTone = 'onSurface') {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong
          key={index}
          className={tone === 'onBrand' ? 'font-semibold text-white' : 'font-semibold text-slate-900'}
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={index}
          className={
            tone === 'onBrand'
              ? 'rounded bg-white/15 px-1.5 py-0.5 text-xs font-mono text-white'
              : 'rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-violet-800'
          }
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={index} className={tone === 'onBrand' ? 'italic text-violet-100' : 'italic text-slate-600'}>
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}

function CoachMessageText({ text, tone = 'onSurface' }: { text: string; tone?: MessageTone }) {
  const normalized = text
    .replace(/\r/g, '')
    .replace(/\s+\*\s+(?=\*\*)/g, ' ')
    .replace(/\s+(?=\d+\.\s+\*\*)/g, '\n');
  const rawLines = normalized.split(/\n+/).map((line) => line.trim()).filter(Boolean);

  type BlockType =
    | { type: 'heading'; title: string; kind: 'assessment' | 'strengths' | 'gaps' | 'companies' | 'roadmap' | 'verdict' | 'general' }
    | { type: 'phase'; title: string }
    | { type: 'company_card'; name: string; focus?: string; action?: string }
    | { type: 'callout'; content: string }
    | { type: 'divider' }
    | { type: 'ordered'; lines: string[] }
    | { type: 'unordered'; lines: string[] }
    | { type: 'paragraph'; content: string };

  const blocks: BlockType[] = [];

  for (const line of rawLines) {
    if (line === '---' || line === '***' || line === '___') {
      blocks.push({ type: 'divider' });
      continue;
    }

    if (/^\*?(?:Note|Notice|Important):/i.test(line)) {
      blocks.push({ type: 'callout', content: line.replace(/^\*|\*$/g, '') });
      continue;
    }

    if (/^(?:Final Verdict|Verdict):?/i.test(line)) {
      blocks.push({
        type: 'heading',
        title: 'Final Verdict & Readiness Assessment',
        kind: 'verdict',
      });
      continue;
    }

    if (/^Profile Assessment:?/i.test(line)) {
      blocks.push({
        type: 'heading',
        title: line.replace(/^#+\s*/, ''),
        kind: 'assessment',
      });
      continue;
    }

    if (/^Strengths & Competitive Edge/i.test(line)) {
      blocks.push({
        type: 'heading',
        title: 'Strengths & Competitive Edge',
        kind: 'strengths',
      });
      continue;
    }

    if (/^Realistic Gaps to Address/i.test(line)) {
      blocks.push({
        type: 'heading',
        title: 'Realistic Gaps to Address',
        kind: 'gaps',
      });
      continue;
    }

    if (/^Company-Specific Alignment/i.test(line)) {
      blocks.push({
        type: 'heading',
        title: 'Company-Specific Alignment & Hiring Loops',
        kind: 'companies',
      });
      continue;
    }

    if (/^Actionable Preparation Roadmap/i.test(line)) {
      blocks.push({
        type: 'heading',
        title: 'Actionable Preparation Roadmap',
        kind: 'roadmap',
      });
      continue;
    }

    const mdHeaderMatch = line.match(/^#{1,6}\s+(.+)$/);
    if (mdHeaderMatch) {
      const headerText = mdHeaderMatch[1].trim();
      if (/^(?:Phase\s+\d+|Milestone\s+\d+|Track\s+[A-Z]|Step\s+\d+):?/i.test(headerText)) {
        blocks.push({
          type: 'phase',
          title: headerText,
        });
      } else {
        blocks.push({
          type: 'heading',
          title: headerText,
          kind: 'general',
        });
      }
      continue;
    }

    if (/^(?:Phase\s+\d+|Milestone\s+\d+|Step\s+\d+|Track\s+[A-Z]):/i.test(line)) {
      blocks.push({
        type: 'phase',
        title: line,
      });
      continue;
    }

    const companyMatch = line.match(/^([A-Za-z0-9&/ ,()]+):\s*Focus:\s*(.+?)(?:\s*Action:\s*(.+))?$/i);
    if (companyMatch) {
      blocks.push({
        type: 'company_card',
        name: companyMatch[1].trim(),
        focus: companyMatch[2].trim(),
        action: companyMatch[3]?.trim(),
      });
      continue;
    }

    const ordered = /^\d+\.\s+/.test(line);
    const unordered = /^[-*•]\s+/.test(line);
    if (ordered || unordered) {
      const cleanLine = line.replace(/^(?:\d+\.|[-*•])\s+/, '');
      const last = blocks.at(-1);
      if (last && last.type === (ordered ? 'ordered' : 'unordered')) {
        last.lines.push(cleanLine);
      } else {
        blocks.push({
          type: ordered ? 'ordered' : 'unordered',
          lines: [cleanLine],
        });
      }
      continue;
    }

    blocks.push({
      type: 'paragraph',
      content: line,
    });
  }

  return (
    <div className="space-y-3 leading-relaxed text-slate-800">
      {blocks.map((block, index) => {
        if (block.type === 'divider') {
          return <hr key={index} className="my-3 border-slate-200" />;
        }

        if (block.type === 'callout') {
          return (
            <div key={index} className="rounded-xl border border-violet-200 bg-violet-50/70 p-3.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
              <span className="font-semibold text-violet-900 block mb-1">Coach Note:</span>
              <p>{formatInline(block.content.replace(/^\*?(?:Note|Notice|Important):\s*/i, ''))}</p>
            </div>
          );
        }

        if (block.type === 'heading') {
          return (
            <div
              key={index}
              className={`rounded-xl border p-3 sm:p-3.5 my-2 ${
                block.kind === 'strengths'
                  ? 'border-emerald-200 bg-emerald-50/60'
                  : block.kind === 'gaps'
                  ? 'border-amber-200 bg-amber-50/60'
                  : block.kind === 'companies'
                  ? 'border-indigo-200 bg-indigo-50/60'
                  : block.kind === 'roadmap'
                  ? 'border-violet-200 bg-violet-50/60'
                  : block.kind === 'verdict'
                  ? 'border-purple-200 bg-purple-50/70 ring-1 ring-purple-300'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center gap-2">
                {block.kind === 'strengths' ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                ) : block.kind === 'gaps' ? (
                  <Target className="h-4 w-4 text-amber-700 shrink-0" />
                ) : block.kind === 'companies' ? (
                  <Building2 className="h-4 w-4 text-indigo-700 shrink-0" />
                ) : block.kind === 'roadmap' ? (
                  <Compass className="h-4 w-4 text-violet-700 shrink-0" />
                ) : block.kind === 'verdict' ? (
                  <Award className="h-4 w-4 text-purple-700 shrink-0" />
                ) : (
                  <Sparkles className="h-4 w-4 text-violet-700 shrink-0" />
                )}
                <h3 className="font-bold text-xs sm:text-sm text-slate-900 tracking-tight">
                  {formatInline(block.title)}
                </h3>
              </div>
            </div>
          );
        }

        if (block.type === 'phase') {
          return (
            <div key={index} className="rounded-xl border border-violet-200/90 bg-white p-3 sm:p-3.5 my-1.5">
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-100 text-violet-700 text-[10px] font-bold">
                  ★
                </span>
                <p className="text-xs sm:text-sm font-bold text-violet-950 tracking-tight">{formatInline(block.title)}</p>
              </div>
            </div>
          );
        }

        if (block.type === 'company_card') {
          return (
            <div key={index} className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 space-y-1.5 my-1.5">
              <div className="flex items-center gap-2">
                <Building2 className="h-3.5 w-3.5 text-indigo-700 shrink-0" />
                <h4 className="font-bold text-xs sm:text-sm text-slate-900">{block.name}</h4>
              </div>
              {block.focus && (
                <div className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-indigo-900 bg-indigo-50 px-1.5 py-0.5 rounded mr-1.5 inline-block">
                    Focus:
                  </span>
                  {formatInline(block.focus)}
                </div>
              )}
              {block.action && (
                <div className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-emerald-900 bg-emerald-50 px-1.5 py-0.5 rounded mr-1.5 inline-block">
                    Action:
                  </span>
                  {formatInline(block.action)}
                </div>
              )}
            </div>
          );
        }

        if (block.type === 'ordered') {
          return (
            <ol key={index} className={`list-decimal space-y-1.5 pl-5 text-xs sm:text-sm ${tone === 'onBrand' ? 'text-white' : 'text-slate-800'}`}>
              {block.lines.map((line, itemIndex) => (
                <li key={itemIndex} className="pl-1 leading-relaxed">{formatInline(line, tone)}</li>
              ))}
            </ol>
          );
        }

        if (block.type === 'unordered') {
          return (
            <ul key={index} className={`list-disc space-y-1.5 pl-5 text-xs sm:text-sm ${tone === 'onBrand' ? 'text-white' : 'text-slate-800'}`}>
              {block.lines.map((line, itemIndex) => (
                <li key={itemIndex} className="pl-1 leading-relaxed">{formatInline(line, tone)}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={index} className={`text-xs sm:text-sm leading-relaxed ${tone === 'onBrand' ? 'text-white' : 'text-slate-800'}`}>
            {formatInline(block.content, tone)}
          </p>
        );
      })}
    </div>
  );
}

type TaskResources = Awaited<ReturnType<typeof coachApi.searchResources>>;
type RoadmapFilter = 'all' | 'todo' | 'done';

const COACH_CACHE_KEY = 'aairo_coach_workspace_cache_v1';

function getCoachCachedData() {
  try {
    const item = sessionStorage.getItem(COACH_CACHE_KEY);
    return item ? JSON.parse(item) : null;
  } catch {
    return null;
  }
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function CoachPage() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const userKey = user?.id || profile?.id || user?.email || 'anon';
  const prefsStorageKey = `aairo_roadmap_prefs_${userKey}`;
  const paceStorageKey = `aairo_roadmap_target_${userKey}`;
  const currentFingerprint = profile
    ? `${profile.id}_${profile.target_role || ''}_${profile.industry_id || ''}_${profile.key_skills?.join(',') || ''}`
    : 'default';

  const [skillGap, setSkillGap] = useState<SkillGap | null>(() => getCoachCachedData()?.skillGap || null);
  const [roadmap, setRoadmap] = useState<Roadmap | null>(() => getCoachCachedData()?.roadmap || null);
  const [conversations, setConversations] = useState<Awaited<ReturnType<typeof coachApi.listConversations>>>(
    () => getCoachCachedData()?.conversations || []
  );
  const [conversation, setConversation] = useState<Conversation | null>(() => getCoachCachedData()?.conversation || null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(() => !getCoachCachedData());
  const [sending, setSending] = useState(false);
  const [isBuildingRoadmap, setIsBuildingRoadmap] = useState(false);
  const [error, setError] = useState('');
  const [coachStatus, setCoachStatus] = useState('');
  const [expandedTaskIds, setExpandedTaskIds] = useState<string[]>(() => {
    const hash = location.hash.startsWith('#task-') ? location.hash.slice(6) : '';
    return hash ? [hash] : [];
  });
  const [selectedTaskId, setSelectedTaskId] = useState<string>(() =>
    location.hash.startsWith('#task-') ? location.hash.slice(6) : ''
  );
  const [roadmapFilter, setRoadmapFilter] = useState<RoadmapFilter | null>(() =>
    readJsonStorage(prefsStorageKey, { filter: null as RoadmapFilter | null, hideCompleted: false }).filter
  );
  const [hideCompleted, setHideCompleted] = useState<boolean>(() =>
    readJsonStorage(prefsStorageKey, { filter: null as RoadmapFilter | null, hideCompleted: false }).hideCompleted
  );
  const [paceTarget, setPaceTarget] = useState<{ targetDate: string; hoursPerWeek: number }>(() =>
    readJsonStorage(paceStorageKey, { targetDate: '', hoursPerWeek: 6 })
  );
  const [undoToast, setUndoToast] = useState<{ taskId: string; title: string; nextCompleted: boolean } | null>(null);
  const [copiedChecklist, setCopiedChecklist] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [resourcesByTaskId, setResourcesByTaskId] = useState<Record<string, TaskResources>>({});
  const [loadingResourceTaskId, setLoadingResourceTaskId] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());
  const undoTimerRef = useRef<number | null>(null);
  const isFetchingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(prefsStorageKey, JSON.stringify({ filter: roadmapFilter, hideCompleted }));
    } catch {
      // ignore storage write error
    }
  }, [prefsStorageKey, roadmapFilter, hideCompleted]);

  useEffect(() => {
    try {
      localStorage.setItem(paceStorageKey, JSON.stringify(paceTarget));
    } catch {
      // ignore storage write error
    }
  }, [paceStorageKey, paceTarget]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  // Auto-resize textarea height to content
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [message]);

  const refreshCoach = useCallback(async (force = false) => {
    if (isFetchingRef.current) return;

    const cached = getCoachCachedData();
    // Avoid unnecessary reprocessing when already cached for this exact profile
    if (!force && cached && cached.fingerprint === currentFingerprint && cached.skillGap && cached.roadmap) {
      setLoading(false);
      return;
    }

    isFetchingRef.current = true;
    setError('');
    try {
      const [gaps, activeRoadmap, history] = await Promise.all([
        coachApi.getSkillGap(), modulesApi.getActiveRoadmap(), coachApi.listConversations(),
      ]);
      setSkillGap(gaps);
      setRoadmap(activeRoadmap);
      setConversations(history || []);
      let activeConv: Conversation | null = null;
      if (history && history[0]) {
        activeConv = await coachApi.getConversation(history[0].id);
        setConversation(activeConv);
      } else {
        setConversation(null);
      }
      try {
        sessionStorage.setItem(
          COACH_CACHE_KEY,
          JSON.stringify({
            fingerprint: currentFingerprint,
            skillGap: gaps,
            roadmap: activeRoadmap,
            conversations: history || [],
            conversation: activeConv,
          })
        );
      } catch {
        // ignore cache write error
      }
    } catch (caught) {
      if (!getCoachCachedData()) {
        setError(caught instanceof Error ? caught.message : 'Coach data could not be loaded.');
      }
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  }, [currentFingerprint]);

  useEffect(() => { void refreshCoach(); }, [refreshCoach]);

  async function createRoadmap() {
    if (isBuildingRoadmap) return;
    setError('');
    setIsBuildingRoadmap(true);
    try {
      const newRoadmap = await coachApi.generateRoadmap();
      setRoadmap(newRoadmap);
      try {
        const item = sessionStorage.getItem(COACH_CACHE_KEY);
        const parsed = item ? JSON.parse(item) : {};
        sessionStorage.setItem(
          COACH_CACHE_KEY,
          JSON.stringify({
            ...parsed,
            roadmap: newRoadmap,
          })
        );
      } catch {
        // ignore
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'A roadmap could not be created.');
    } finally {
      setIsBuildingRoadmap(false);
    }
  }

  async function toggleTask(taskId: string, isUndo = false) {
    if (!roadmap) return;
    const previousRoadmap = roadmap;
    const targetTask = roadmap.tasks.find((t) => t.id === taskId);
    if (!targetTask) return;
    const nextCompleted = !targetTask.is_completed;
    const optimisticRoadmap: Roadmap = {
      ...roadmap,
      tasks: roadmap.tasks.map((t) => (t.id === taskId ? { ...t, is_completed: nextCompleted } : t)),
    };
    setRoadmap(optimisticRoadmap);
    setError('');

    try {
      await modulesApi.toggleRoadmapTask(taskId);
      const next = await modulesApi.getActiveRoadmap();
      const resolved = next ?? optimisticRoadmap;
      setRoadmap(resolved);
      try {
        const item = sessionStorage.getItem(COACH_CACHE_KEY);
        const parsed = item ? JSON.parse(item) : {};
        sessionStorage.setItem(
          COACH_CACHE_KEY,
          JSON.stringify({
            ...parsed,
            roadmap: resolved,
          })
        );
      } catch {
        // ignore
      }
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      if (!isUndo) {
        setUndoToast({ taskId, title: targetTask.title, nextCompleted });
        undoTimerRef.current = window.setTimeout(() => setUndoToast(null), 5000);
      } else {
        setUndoToast(null);
      }
    } catch (caught) {
      setRoadmap(previousRoadmap);
      setError(caught instanceof Error ? caught.message : 'Roadmap progress could not be saved.');
    }
  }

  async function openConversation(id: string) {
    try {
      const conv = await coachApi.getConversation(id);
      setConversation(conv);
      setConfirmDeleteId(null);
      setCoachStatus('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Conversation could not be loaded.');
    }
  }

  async function deleteCurrentConversation(id: string) {
    setError('');
    try {
      await coachApi.deleteConversation(id);
      setConfirmDeleteId(null);
      const history = await coachApi.listConversations();
      setConversations(history);
      if (history.length > 0) {
        const nextConv = await coachApi.getConversation(history[0].id);
        setConversation(nextConv);
      } else {
        setConversation(null);
      }
      setCoachStatus('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Conversation could not be deleted.');
    }
  }

  async function sendMessage(event?: React.FormEvent) {
    if (event) event.preventDefault();
    const text = message.trim();
    if (!text || sending) return;
    setSending(true);
    setError('');
    try {
      const result = await coachApi.chat(text, conversation?.id);
      setMessage('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      setCoachStatus(result.ai_status === 'ai_generated'
        ? ''
        : 'Your message was saved. A response is temporarily unavailable; you can retry later.');
      setConversation(await coachApi.getConversation(result.conversation_id));
      const history = await coachApi.listConversations();
      setConversations(history);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Your message could not be sent.');
    } finally {
      setSending(false);
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      if (e.ctrlKey || e.shiftKey) {
        // Ctrl+Enter or Shift+Enter allows new line
        return;
      }
      // Enter alone sends message
      e.preventDefault();
      if (message.trim() && !sending) {
        void sendMessage();
      }
    }
  };

  const roadmapTasks = useMemo(() => roadmap?.tasks ?? [], [roadmap]);
  const doneCount = useMemo(() => roadmapTasks.filter((t) => t.is_completed).length, [roadmapTasks]);
  const totalCount = roadmapTasks.length;
  const completionPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const activeTask = useMemo(
    () => roadmapTasks.find((t) => t.id === selectedTaskId) ?? roadmapTasks[0] ?? null,
    [roadmapTasks, selectedTaskId],
  );

  const visibleTasks = useMemo(() => {
    return roadmapTasks.filter((t) => {
      if (hideCompleted && t.is_completed) return false;
      if (roadmapFilter === 'todo') return !t.is_completed;
      if (roadmapFilter === 'done') return t.is_completed;
      return true;
    });
  }, [roadmapTasks, hideCompleted, roadmapFilter]);

  const loadTaskResources = useCallback(async (taskId: string, topicTitle: string) => {
    const role = (profile?.target_role || '').trim();
    if (!role || resourcesByTaskId[taskId] || typeof coachApi.searchResources !== 'function') return;
    setLoadingResourceTaskId(taskId);
    try {
      const res = await coachApi.searchResources(topicTitle, role);
      setResourcesByTaskId((prev) => ({ ...prev, [taskId]: res }));
    } catch {
      // keep silent; user can still use Learn/Practice/Ask coach
    } finally {
      setLoadingResourceTaskId((prev) => (prev === taskId ? null : prev));
    }
  }, [profile?.target_role, resourcesByTaskId]);

  function selectAndExpandTask(taskId: string, title: string, toggleExpand = true) {
    setSelectedTaskId(taskId);
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', `#task-${taskId}`);
    }
    if (toggleExpand) {
      setExpandedTaskIds((prev) => (prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]));
    }
    void loadTaskResources(taskId, title);
  }

  useEffect(() => {
    if (!activeTask || !profile?.target_role) return;
    if (!selectedTaskId) {
      setSelectedTaskId(activeTask.id);
    }
    if (!resourcesByTaskId[activeTask.id] && loadingResourceTaskId !== activeTask.id) {
      void loadTaskResources(activeTask.id, activeTask.title);
    }
  }, [activeTask, selectedTaskId, profile?.target_role, resourcesByTaskId, loadingResourceTaskId, loadTaskResources]);

  function askCoachAboutTask(taskTitle: string) {
    setMessage(`Help me with roadmap step: ${taskTitle}`);
    textareaRef.current?.focus();
    textareaRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }

  async function copyRoadmapChecklist() {
    if (!roadmap) return;
    const lines = [
      `# ${roadmap.title}`,
      ...roadmap.tasks.map((t) => `- [${t.is_completed ? 'x' : ' '}] ${t.title}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedChecklist(true);
      window.setTimeout(() => setCopiedChecklist(false), 2000);
    } catch {
      // ignore clipboard error
    }
  }

  const paceSummary = useMemo(() => {
    const remaining = totalCount - doneCount;
    if (remaining <= 0) return 'All roadmap steps completed.';
    if (!paceTarget.targetDate) {
      const estWeeks = Math.max(1, Math.ceil((remaining * 2) / Math.max(1, paceTarget.hoursPerWeek)));
      return `${remaining} steps left · ~${estWeeks} wk at ${paceTarget.hoursPerWeek} hrs/wk`;
    }
    const msLeft = new Date(paceTarget.targetDate).getTime() - nowMs;
    const weeksLeft = Math.max(1, Math.ceil(msLeft / (7 * 24 * 60 * 60 * 1000)));
    const perWeek = Math.max(1, Math.ceil(remaining / weeksLeft));
    return `${remaining} steps left · ~${perWeek} step${perWeek > 1 ? 's' : ''}/wk by ${paceTarget.targetDate}`;
  }, [totalCount, doneCount, paceTarget, nowMs]);

  if (loading) {
    return <CoachLoadingWorkspace onSelectPrompt={(prompt) => setMessage(prompt)} />;
  }

  return (
    <section className="space-y-6">
      <header className="w-fit max-w-full rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-5 text-slate-900 sm:px-8 sm:py-5">
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Build a grounded plan for your next move</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Recommendations use your profile and published learning content. Self-reported skills are kept separate from assessed evidence.</p>
      </header>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <div className="space-y-6">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                <Target className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-semibold text-slate-900">Skill analysis</h2>
                <p className="text-xs text-slate-500">Profile-grounded strengths, focus areas, and self-reported competencies</p>
              </div>
            </div>
            {skillGap && (
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${skillGap.ai_status === 'ai_generated' ? 'bg-violet-100 text-violet-800' : 'bg-slate-100 text-slate-700'}`}>
                {skillGap.ai_status === 'ai_generated' ? 'AI-assisted summary' : 'Profile-based summary'}
              </span>
            )}
          </div>
          {skillGap?.coach_summary && (
            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 text-sm leading-6 text-slate-700">
              <p>{skillGap.coach_summary.replace(/\s*\([A-Za-z]+Error\)/g, '')}</p>
              {skillGap.ai_status !== 'ai_generated' && (
                <p className="mt-1.5 text-xs text-slate-500">
                  Target role: <strong>{profile?.target_role || 'Not set'}</strong> · Complete a timed assessment or mock interview to convert self-reported skills into verified evidence.
                </p>
              )}
            </div>
          )}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {!!skillGap?.self_reported_skills.length && (
              <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4 flex flex-col justify-between">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your self-reported skills ({skillGap.self_reported_skills.length})</h3>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {skillGap.self_reported_skills.map((skill) => (
                      <span key={skill} className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
                {!!skillGap?.evidence_sources?.length && (
                  <p className="mt-3 pt-2.5 border-t border-slate-200/70 text-[11px] text-slate-500">
                    Sources: {skillGap.evidence_sources.join(' · ')}
                  </p>
                )}
              </div>
            )}
            {(!!skillGap?.strong_skills.length || !!skillGap?.weak_skills.length || !!skillGap?.missing_skills.length) && (
              <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/50 p-4">
                {!!skillGap?.strong_skills.length && <div><h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Strengths to build on</h3><p className="mt-1 text-sm text-slate-800">{skillGap.strong_skills.join(', ')}</p></div>}
                {!!skillGap?.weak_skills.length && <div><h3 className="text-xs font-semibold uppercase tracking-wide text-amber-700">Areas to strengthen</h3><p className="mt-1 text-sm text-slate-800">{skillGap.weak_skills.join(', ')}</p></div>}
                {!!skillGap?.missing_skills.length && <div><h3 className="text-xs font-semibold uppercase tracking-wide text-violet-700">Potential role requirements</h3><p className="mt-1 text-sm text-slate-800">{skillGap.missing_skills.join(', ')}</p></div>}
              </div>
            )}
          </div>
          {!!skillGap?.learning_priorities.length && (
            <div className="mt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Priority focus areas</h3>
              <div className="grid gap-3 md:grid-cols-3">
                {skillGap.learning_priorities.map((item) => (
                  <div key={`${item.priority}-${item.skill_or_topic}`} className="rounded-xl border border-violet-100 bg-violet-50/70 p-3.5 text-xs text-slate-800">
                    <strong className="text-violet-950">{item.priority}. {item.skill_or_topic}</strong>
                    <p className="mt-1 leading-relaxed text-slate-600">{item.actionable_recommendation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          {!!skillGap?.skill_evidence && Object.keys(skillGap.skill_evidence).length > 0 && <details className="mt-3 text-xs text-slate-500"><summary className="cursor-pointer font-medium hover:text-slate-700">Evidence and provenance</summary><ul className="mt-2 space-y-1 pl-2">{Object.entries(skillGap.skill_evidence).map(([skill, evidence]) => <li key={skill}>{skill}: {evidence}</li>)}</ul></details>}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                <BookOpen className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-semibold text-slate-900">Learning roadmap</h2>
                <p className="text-xs text-slate-500">AI-suggested milestones &amp; matched published modules for your target role</p>
              </div>
            </div>
            {roadmap && (
              <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                <button
                  type="button"
                  onClick={() => void createRoadmap()}
                  disabled={isBuildingRoadmap}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isBuildingRoadmap ? 'animate-spin' : ''}`} />
                  <span>{isBuildingRoadmap ? 'Rebuilding…' : 'Regenerate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void copyRoadmapChecklist()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  <span>{copiedChecklist ? 'Copied!' : 'Copy checklist'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print</span>
                </button>
              </div>
            )}
          </div>
          {!roadmap ? (
            isBuildingRoadmap ? (
              <div className="mt-4 rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50/70 via-white to-indigo-50/50 p-5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
                  <Sparkles className="h-6 w-6 animate-spin" />
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900">Building your personalized roadmap…</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Analyzing your target role, skill gaps, and mapping published modules into an actionable milestone sequence.
                </p>
                <div className="mx-auto mt-4 max-w-xs">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-violet-100">
                    <div className="h-full rounded-full bg-violet-600 animate-pulse" style={{ width: '85%' }} />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-center gap-2 text-xs text-violet-800 font-medium">
                  <span className="h-2 w-2 rounded-full bg-violet-600 animate-ping" />
                  Curating learning milestones
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-dashed p-5 text-sm text-slate-600">
                <p>No active roadmap yet. It can be built from existing published modules.</p>
                <button
                  onClick={() => void createRoadmap()}
                  className="mt-3 rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white transition hover:bg-violet-800"
                >
                  Build roadmap
                </button>
              </div>
            )
          ) : (
            <div className="mt-4 space-y-4">
              {roadmap.is_stale && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 print:hidden">
                  <span>Your profile was updated after this roadmap was built.</span>
                  <button type="button" onClick={() => void createRoadmap()} className="font-semibold underline hover:text-amber-950">
                    Regenerate roadmap
                  </button>
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-semibold text-slate-900">{roadmap.title}</h3>
                  <span className="text-xs font-semibold text-violet-800">
                    {doneCount} / {totalCount} completed ({completionPct}%)
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{(roadmap.description ?? '').split('\n')[0]}</p>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-violet-700 transition-all" style={{ width: `${completionPct}%` }} />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs print:hidden">
                <div className="flex flex-wrap items-center gap-1">
                  {(['all', 'todo', 'done'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setRoadmapFilter((prev) => (prev === f ? null : f))}
                      className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${
                        roadmapFilter === f ? 'bg-violet-700 text-white' : 'text-slate-600 hover:bg-slate-200/70'
                      }`}
                    >
                      {f === 'todo' ? 'To do' : f}
                    </button>
                  ))}
                  <label className="ml-2 inline-flex cursor-pointer items-center gap-1.5 text-slate-600">
                    <input
                      type="checkbox"
                      checked={hideCompleted}
                      onChange={(e) => setHideCompleted(e.target.checked)}
                      className="h-3.5 w-3.5 accent-violet-700"
                    />
                    <span>Hide completed</span>
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTaskIds(
                        expandedTaskIds.length === roadmapTasks.length ? [] : roadmapTasks.map((t) => t.id)
                      )
                    }
                    className="font-medium text-violet-800 hover:underline"
                  >
                    {expandedTaskIds.length === roadmapTasks.length ? 'Collapse all' : 'Expand all'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600 print:hidden">
                <span className="font-medium text-slate-700">{paceSummary}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1">
                    <span>Hrs/wk</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={paceTarget.hoursPerWeek}
                      onChange={(e) =>
                        setPaceTarget((p) => ({ ...p, hoursPerWeek: Math.max(1, Number(e.target.value) || 1) }))
                      }
                      className="w-12 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-900"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1">
                    <span>Target</span>
                    <input
                      type="date"
                      value={paceTarget.targetDate}
                      onChange={(e) => setPaceTarget((p) => ({ ...p, targetDate: e.target.value }))}
                      className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-900"
                    />
                  </label>
                </div>
              </div>

              {undoToast && (
                <div role="status" className="flex items-center justify-between gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900 print:hidden">
                  <span>
                    Marked <strong>{undoToast.title}</strong> as {undoToast.nextCompleted ? 'completed' : 'to do'}.
                  </span>
                  <button
                    type="button"
                    onClick={() => void toggleTask(undoToast.taskId, true)}
                    className="inline-flex items-center gap-1 font-semibold text-violet-800 underline"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>Undo</span>
                  </button>
                </div>
              )}

              <div className="grid gap-4 lg:grid-cols-12">
                <ol className="relative space-y-2.5 lg:col-span-7">
                  {visibleTasks.length === 0 ? (
                    <li className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                      No roadmap steps match this filter.
                    </li>
                  ) : (
                    visibleTasks.map((task, idx) => {
                      const expanded = expandedTaskIds.includes(task.id);
                      const isSelected = activeTask?.id === task.id;
                      return (
                        <li
                          key={task.id}
                          id={`task-${task.id}`}
                          className={`rounded-xl border p-3 transition ${
                            isSelected
                              ? 'border-violet-300 bg-violet-50/40'
                              : 'border-slate-200 bg-slate-50/70'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex items-center gap-2 pt-0.5">
                              <span
                                aria-hidden="true"
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                  task.is_completed
                                    ? 'bg-emerald-600 text-white'
                                    : isSelected
                                    ? 'bg-violet-700 text-white ring-4 ring-violet-100'
                                    : 'border border-slate-300 bg-white text-slate-600'
                                }`}
                              >
                                {task.is_completed ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                              </span>
                              <input
                                aria-label={`Complete ${task.title}`}
                                type="checkbox"
                                checked={task.is_completed}
                                onChange={() => void toggleTask(task.id)}
                                className="h-4 w-4 accent-violet-700"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() => selectAndExpandTask(task.id, task.title, true)}
                                className="flex w-full items-center justify-between gap-2 text-left text-sm font-medium text-slate-900"
                              >
                                <span className={task.is_completed ? 'line-through text-slate-500' : ''}>
                                  {task.title}
                                </span>
                                <ChevronDown
                                  className={`h-4 w-4 shrink-0 text-violet-700 transition-transform ${
                                    expanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                              {expanded && (
                                <div className="mt-2 border-t border-slate-200 pt-2">
                                  {task.description && (
                                    <p className="text-xs leading-5 text-slate-600">{task.description}</p>
                                  )}
                                  <div className="mt-2.5 flex flex-wrap items-center gap-2 print:hidden">
                                    <Link
                                      to={
                                        task.module_id
                                          ? `/modules?moduleId=${encodeURIComponent(task.module_id)}`
                                          : `/modules?q=${encodeURIComponent(task.title)}`
                                      }
                                      className="inline-flex items-center gap-1 rounded-md bg-violet-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-800"
                                    >
                                      <span>Learn</span>
                                      <ArrowRight className="h-3 w-3" />
                                    </Link>
                                    <Link
                                      to={`/testing?topic=${encodeURIComponent(task.title)}`}
                                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                      Practice
                                    </Link>
                                    <Link
                                      to={`/question-bank?q=${encodeURIComponent(task.title)}`}
                                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                      Quick quiz
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => askCoachAboutTask(task.title)}
                                      className="rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800 hover:bg-violet-100"
                                    >
                                      Ask coach
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })
                  )}
                </ol>

                <aside className="rounded-xl border border-slate-200 bg-[#F9F9F9] p-4 lg:col-span-5 lg:self-start print:hidden">
                  {activeTask ? (
                    <div className="space-y-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-700">
                          Selected step
                        </p>
                        <h4 className="mt-0.5 text-sm font-semibold text-slate-900">{activeTask.title}</h4>
                        {activeTask.description && (
                          <p className="mt-1 text-xs leading-5 text-slate-600">{activeTask.description}</p>
                        )}
                      </div>
                      <div className="border-t border-slate-200 pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">Curated resources</span>
                          {!resourcesByTaskId[activeTask.id] && (
                            <button
                              type="button"
                              onClick={() => void loadTaskResources(activeTask.id, activeTask.title)}
                              disabled={loadingResourceTaskId === activeTask.id || !profile?.target_role}
                              className="text-xs font-medium text-violet-700 hover:underline disabled:opacity-50"
                            >
                              {loadingResourceTaskId === activeTask.id ? 'Loading…' : 'Load resources'}
                            </button>
                          )}
                        </div>
                        {!profile?.target_role ? (
                          <p className="mt-1.5 text-xs text-slate-500">
                            Set a target role in your profile to load tailored videos and articles.
                          </p>
                        ) : loadingResourceTaskId === activeTask.id ? (
                          <p className="mt-2 text-xs text-slate-500">Searching top videos and articles…</p>
                        ) : resourcesByTaskId[activeTask.id] ? (
                          <div className="mt-2 space-y-2.5 text-xs">
                            {resourcesByTaskId[activeTask.id].videos.slice(0, 3).map((v, i) => (
                              <a
                                key={`v-${i}`}
                                href={v.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 hover:border-violet-300"
                              >
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <Video className="h-3.5 w-3.5 shrink-0 text-violet-700" />
                                  <span className="truncate font-medium text-slate-800">{v.title}</span>
                                </span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                              </a>
                            ))}
                            {!!resourcesByTaskId[activeTask.id].blogs?.length && (
                              <div className="space-y-1.5">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Engineering Blogs &amp; Guides</p>
                                {resourcesByTaskId[activeTask.id].blogs!.slice(0, 3).map((b, i) => (
                                  <a
                                    key={`b-${i}`}
                                    href={b.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 hover:border-[#8A36A7]"
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#8A36A7]" />
                                      <span className="truncate font-medium text-slate-800">{b.title}</span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1 text-[10px] text-slate-400">
                                      <span>{b.source}</span>
                                      <ExternalLink className="h-3 w-3" />
                                    </span>
                                  </a>
                                ))}
                              </div>
                            )}
                            {!!resourcesByTaskId[activeTask.id].articles.length && (
                              <div className="space-y-1.5">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Research Papers</p>
                                {resourcesByTaskId[activeTask.id].articles.slice(0, 3).map((a, i) => (
                                  <a
                                    key={`a-${i}`}
                                    href={a.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 hover:border-violet-300"
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                                      <span className="truncate font-medium text-slate-800">{a.title}</span>
                                    </span>
                                    <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                                  </a>
                                ))}
                              </div>
                            )}
                            {resourcesByTaskId[activeTask.id].videos.length === 0 &&
                              resourcesByTaskId[activeTask.id].articles.length === 0 &&
                              !(resourcesByTaskId[activeTask.id].blogs?.length) && (
                                <p className="text-slate-500">No external resources returned for this step.</p>
                              )}
                          </div>
                        ) : (
                          <p className="mt-1.5 text-xs text-slate-500">
                            Click any step or &ldquo;Load resources&rdquo; to fetch up to 3 videos and 3 articles.
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Select a roadmap step to see details and resources.</p>
                  )}
                </aside>
              </div>
            </div>
          )}
        </article>
      </div>

      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white print:hidden">
        <div className="flex flex-col gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-200 bg-white text-slate-800"><Bot className="h-5 w-5 stroke-[2.5] text-slate-800" /></span><div><h2 className="font-semibold text-slate-900">Career coach</h2><p className="mt-0.5 text-xs text-slate-500">Your private space for career and learning guidance</p></div></div>
          <div className="flex flex-wrap items-center gap-2">
            {conversation && (
              <button
                type="button"
                onClick={() => { setConversation(null); setConfirmDeleteId(null); setCoachStatus(''); }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                New conversation
              </button>
            )}
            {(conversations || []).length > 0 && (
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
                <span>History</span>
                <select
                  aria-label="Choose conversation"
                  className="max-w-44 truncate bg-transparent text-xs font-medium text-slate-900 outline-none cursor-pointer"
                  value={conversation?.id ?? ''}
                  onChange={(event) => event.target.value ? void openConversation(event.target.value) : setConversation(null)}
                >
                  <option value="">New conversation</option>
                  {(conversations || []).map((item) => (
                    <option key={item.id} value={item.id}>{item.title}</option>
                  ))}
                </select>
              </label>
            )}
            {conversation && (
              confirmDeleteId === conversation.id ? (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs">
                  <span className="font-medium text-rose-800">Delete?</span>
                  <button
                    type="button"
                    onClick={() => void deleteCurrentConversation(conversation.id)}
                    className="rounded bg-rose-700 px-2 py-0.5 font-semibold text-white hover:bg-rose-800"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="rounded px-1.5 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(conversation.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 hover:border-rose-300 active:scale-95"
                  title="Delete this conversation"
                  aria-label="Delete this conversation"
                >
                  <Trash2 className="h-3.5 w-3.5 stroke-[2.25]" />
                  <span>Delete</span>
                </button>
              )
            )}
          </div>
        </div>
        <div className="max-h-[34rem] min-h-64 space-y-5 overflow-y-auto bg-gradient-to-b from-slate-50/80 to-white p-4 sm:p-5" aria-live="polite">
          {conversation?.messages.map((item) => (
            <div key={item.id} className={`flex ${item.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`w-fit max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-7 sm:max-w-[82%] ${
                  item.sender === 'user'
                    ? 'rounded-br-md border border-violet-200 bg-violet-50 text-slate-900'
                    : 'rounded-bl-md border border-slate-200 bg-white text-slate-900'
                }`}
              >
                <p
                  className={`mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] ${
                    item.sender === 'user' ? 'text-violet-800' : 'text-slate-500'
                  }`}
                >
                  {item.sender === 'user' ? 'You' : item.sender === 'assistant' ? 'Career coach' : 'System'}
                </p>
                <CoachMessageText text={item.message_text} tone="onSurface" />
              </div>
            </div>
          ))}
          {!conversation?.messages.length && <div className="mx-auto max-w-lg py-10 text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-200 bg-white text-slate-800"><Bot className="h-6 w-6 stroke-[2.5] text-slate-800" /></span><h3 className="mt-4 font-semibold text-slate-900">What would you like to work on?</h3><p className="mt-1 text-sm leading-6 text-slate-500">Ask about your target role, a skill you want to build, or how to prepare for an interview.</p></div>}
          {sending && (
            <div role="status" className="flex items-center gap-2 rounded-xl border border-violet-100 bg-violet-50/80 px-3.5 py-2.5 text-xs font-medium text-violet-800">
              <Bot className="h-4 w-4 stroke-[2.5] text-violet-700" />
              <span>The coach is preparing a response…</span>
              <span className="inline-flex space-x-1 ml-1">
                <span className="h-1.5 w-1.5 rounded-full bg-violet-600 animate-bounce [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-violet-600 animate-bounce [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-violet-600 animate-bounce" />
              </span>
            </div>
          )}
          {coachStatus && <p role="status" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">{coachStatus}</p>}
        </div>
        <form
          onSubmit={(event) => void sendMessage(event)}
          className="border-t border-slate-200 bg-white p-3.5 sm:px-5 sm:py-4"
        >
          <div className="flex items-end gap-2.5 sm:gap-3">
            <div className="relative min-w-0 flex-1">
              <label htmlFor="coach-message" className="sr-only">
                Message the coach
              </label>
              <textarea
                ref={textareaRef}
                id="coach-message"
                aria-label="Message the coach"
                rows={1}
                maxLength={10000}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={handleKeyDown}
                className="block w-full resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition-all"
                style={{ minHeight: '42px', maxHeight: '180px' }}
                placeholder="Ask a question or request guidance… (Press Enter to send, Ctrl+Enter for next line)"
              />
            </div>
            <button
              type="submit"
              disabled={!message.trim() || sending}
              className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs sm:text-sm font-semibold text-white transition-all hover:bg-violet-800 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600"
            >
              <span>{sending ? 'Sending…' : 'Send message'}</span>
              <Send className="h-3.5 w-3.5 stroke-[2.25]" />
            </button>
          </div>
          <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-slate-400 font-normal">
            <span>Press <kbd className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-600">Enter</kbd> to send, <kbd className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-600">Ctrl+Enter</kbd> for next line</span>
            <span>{message.length}/10,000</span>
          </div>
        </form>
      </article>
    </section>
  );
}
