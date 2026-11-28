import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Bot, BookOpen, ChevronDown, Send, Sparkles, Target, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { coachApi, modulesApi } from '../../api/services';
import type { Roadmap } from '../../types';
import { RequiredLabel } from '../../components/common/RequiredMark';
import { CoachLoadingWorkspace } from '../../components/coach/CoachLoadingWorkspace';

type SkillGap = Awaited<ReturnType<typeof coachApi.getSkillGap>>;
type Conversation = Awaited<ReturnType<typeof coachApi.getConversation>>;

function formatInline(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={index} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-violet-800">{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={index} className="italic text-slate-600">{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function CoachMessageText({ text }: { text: string }) {
  const normalized = text
    .replace(/\r/g, '')
    .replace(/\s+\*\s+(?=\*\*)/g, ' ')
    .replace(/\s+(?=\d+\.\s+\*\*)/g, '\n');
  const rawLines = normalized.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const blocks: Array<{ type: 'paragraph' | 'ordered' | 'unordered' | 'divider' | 'callout' | 'phase'; lines: string[] }> = [];

  for (const line of rawLines) {
    if (line === '---' || line === '***' || line === '___') {
      blocks.push({ type: 'divider', lines: [] });
      continue;
    }
    if (/^\*?(?:Note|Notice|Important):/i.test(line)) {
      blocks.push({ type: 'callout', lines: [line.replace(/^\*|\*$/g, '')] });
      continue;
    }
    if (/^(?:Phase\s+\d+|Milestone\s+\d+|Step\s+\d+):/i.test(line)) {
      blocks.push({ type: 'phase', lines: [line] });
      continue;
    }
    const ordered = /^\d+\.\s+/.test(line);
    const unordered = /^[-*•]\s+/.test(line);
    const type = ordered ? 'ordered' : unordered ? 'unordered' : 'paragraph';
    const previous = blocks.at(-1);
    if (previous?.type === type && (type === 'ordered' || type === 'unordered')) {
      previous.lines.push(line.replace(/^(?:\d+\.|[-*•])\s+/, ''));
    } else {
      blocks.push({ type, lines: [line.replace(/^(?:\d+\.|[-*•])\s+/, '')] });
    }
  }

  return (
    <div className="space-y-3 leading-relaxed">
      {blocks.map((block, index) => {
        if (block.type === 'divider') {
          return <hr key={index} className="my-3 border-slate-200" />;
        }
        if (block.type === 'callout') {
          return (
            <div key={index} className="rounded-xl border border-violet-200/70 bg-violet-50/70 p-3.5 text-xs sm:text-sm text-slate-700 leading-6 shadow-2xs">
              <span className="font-semibold text-violet-900 block mb-1">Coach Note:</span>
              <p>{formatInline(block.lines[0].replace(/^\*?(?:Note|Notice|Important):\s*/i, ''))}</p>
            </div>
          );
        }
        if (block.type === 'phase') {
          return (
            <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 shadow-2xs">
              <p className="text-sm font-bold text-slate-900">{formatInline(block.lines[0])}</p>
            </div>
          );
        }
        if (block.type === 'ordered') {
          return (
            <ol key={index} className="list-decimal space-y-2 pl-5">
              {block.lines.map((line, itemIndex) => (
                <li key={itemIndex} className="pl-1">{formatInline(line)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === 'unordered') {
          return (
            <ul key={index} className="list-disc space-y-2 pl-5">
              {block.lines.map((line, itemIndex) => (
                <li key={itemIndex} className="pl-1">{formatInline(line)}</li>
              ))}
            </ul>
          );
        }
        const heading = block.lines[0].match(/^#{1,3}\s+(.+)$/);
        if (heading) {
          return <h3 key={index} className="font-bold text-base text-slate-900 pt-1">{formatInline(heading[1])}</h3>;
        }
        return <p key={index}>{formatInline(block.lines[0])}</p>;
      })}
    </div>
  );
}

const COACH_CACHE_KEY = 'aairo_coach_workspace_cache_v1';

export function CoachPage() {
  const cachedData = (() => {
    try {
      const item = sessionStorage.getItem(COACH_CACHE_KEY);
      return item ? JSON.parse(item) : null;
    } catch {
      return null;
    }
  })();

  const [skillGap, setSkillGap] = useState<SkillGap | null>(cachedData?.skillGap || null);
  const [roadmap, setRoadmap] = useState<Roadmap | null>(cachedData?.roadmap || null);
  const [conversations, setConversations] = useState<Awaited<ReturnType<typeof coachApi.listConversations>>>(
    cachedData?.conversations || []
  );
  const [conversation, setConversation] = useState<Conversation | null>(cachedData?.conversation || null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(!cachedData);
  const [sending, setSending] = useState(false);
  const [isBuildingRoadmap, setIsBuildingRoadmap] = useState(false);
  const [error, setError] = useState('');
  const [coachStatus, setCoachStatus] = useState('');
  const [expandedTaskId, setExpandedTaskId] = useState('');
  const isFetchingRef = useRef(false);

  const refreshCoach = useCallback(async () => {
    if (isFetchingRef.current) return;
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
      if (!cachedData) {
        setError(caught instanceof Error ? caught.message : 'Coach data could not be loaded.');
      }
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => { void refreshCoach(); }, [refreshCoach]);

  async function createRoadmap() {
    if (isBuildingRoadmap) return;
    setError('');
    setIsBuildingRoadmap(true);
    try {
      setRoadmap(await coachApi.generateRoadmap());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'A roadmap could not be created.');
    } finally {
      setIsBuildingRoadmap(false);
    }
  }

  async function toggleTask(taskId: string) {
    try {
      await modulesApi.toggleRoadmapTask(taskId);
      setRoadmap(await modulesApi.getActiveRoadmap());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Roadmap progress could not be saved.');
    }
  }

  async function openConversation(id: string) {
    try {
      setConversation(await coachApi.getConversation(id));
      setCoachStatus('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Conversation could not be loaded.');
    }
  }

  async function deleteCurrentConversation(id: string) {
    if (!window.confirm('Are you sure you want to delete this conversation? This action cannot be undone.')) {
      return;
    }
    setError('');
    try {
      await coachApi.deleteConversation(id);
      const history = await coachApi.listConversations();
      setConversations(history);
      if (history.length > 0) {
        setConversation(await coachApi.getConversation(history[0].id));
      } else {
        setConversation(null);
      }
      setCoachStatus('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Conversation could not be deleted.');
    }
  }

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!text || sending) return;
    setSending(true);
    setError('');
    try {
      const result = await coachApi.chat(text, conversation?.id);
      setMessage('');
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

  if (loading) {
    return <CoachLoadingWorkspace onSelectPrompt={(prompt) => setMessage(prompt)} />;
  }

  return (
    <section className="space-y-6">
      <header className="rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-6 text-slate-900 shadow-sm shadow-violet-950/5 sm:p-8">
        <h1 className="mt-2 text-3xl font-bold text-slate-950">Build a grounded plan for your next move</h1>
        <p className="mt-2 max-w-none text-sm leading-6 text-slate-600 sm:whitespace-nowrap xl:whitespace-normal">Recommendations use your profile and published learning content. Self-reported skills are kept separate from assessed evidence.</p>
      </header>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <div className="grid gap-5 xl:grid-cols-2">
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3"><Target className="h-5 w-5 text-violet-700" /><div><h2 className="font-semibold text-slate-900">Skill analysis</h2><p className="text-xs text-slate-500">A profile-based view of your current strengths and next steps</p></div></div>
          <p className="mt-4 text-sm leading-6 text-slate-700">{skillGap?.coach_summary}</p>
          {!!skillGap?.self_reported_skills.length && <div className="mt-4"><h3 className="text-sm font-semibold">Your self-reported skills</h3><div className="mt-2 flex flex-wrap gap-2">{skillGap.self_reported_skills.map((skill) => <span key={skill} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">{skill}</span>)}</div></div>}
          {!!skillGap?.strong_skills.length && <div className="mt-4"><h3 className="text-sm font-semibold">Strengths to build on</h3><p className="mt-1 text-sm text-slate-700">{skillGap.strong_skills.join(', ')}</p></div>}
          {!!skillGap?.weak_skills.length && <div className="mt-4"><h3 className="text-sm font-semibold">Areas to strengthen</h3><p className="mt-1 text-sm text-slate-700">{skillGap.weak_skills.join(', ')}</p></div>}
          {!!skillGap?.missing_skills.length && <div className="mt-4"><h3 className="text-sm font-semibold">Potential role requirements</h3><p className="mt-1 text-sm text-slate-700">{skillGap.missing_skills.join(', ')}</p><p className="mt-1 text-xs text-slate-500">These are recommendations based on available role content, not proof that you lack a skill.</p></div>}
          {!!skillGap?.learning_priorities.length && <div className="mt-4 space-y-2">{skillGap.learning_priorities.map((item) => <div key={`${item.priority}-${item.skill_or_topic}`} className="rounded-lg bg-violet-50 p-3 text-sm"><strong>{item.priority}. {item.skill_or_topic}</strong><p className="mt-1">{item.actionable_recommendation}</p></div>)}</div>}
          {!!skillGap?.skill_evidence && <details className="mt-4 text-xs text-slate-500"><summary className="cursor-pointer">Evidence and provenance</summary><ul className="mt-2 space-y-1">{Object.entries(skillGap.skill_evidence).map(([skill, evidence]) => <li key={skill}>{skill}: {evidence}</li>)}</ul></details>}
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3"><BookOpen className="h-5 w-5 text-violet-700" /><div><h2 className="font-semibold text-slate-900">Learning roadmap</h2><p className="text-xs text-slate-500">Published modules matched to your industry, target role, and self-reported skills</p></div></div>
          {!roadmap ? (
            isBuildingRoadmap ? (
              <div className="mt-4 rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50/70 via-white to-indigo-50/50 p-6 text-center shadow-xs">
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
          ) : <>
            <h3 className="mt-4 text-lg font-semibold">{roadmap.title}</h3><p className="mt-1 text-sm text-slate-600">{(roadmap.description ?? '').split('\n')[0]}</p>
            <ol className="mt-4 space-y-2">{roadmap.tasks.map((task) => { const expanded = expandedTaskId === task.id; return <li key={task.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"><div className="flex items-start gap-3"><input aria-label={`Complete ${task.title}`} type="checkbox" checked={task.is_completed} onChange={() => void toggleTask(task.id)} className="mt-1 h-4 w-4 accent-violet-700" /><div className="min-w-0 flex-1"><button type="button" aria-expanded={expanded} onClick={() => setExpandedTaskId(expanded ? '' : task.id)} className="flex w-full items-center justify-between gap-3 text-left font-medium text-slate-900"><span>{task.title}</span><ChevronDown className={`h-4 w-4 shrink-0 text-violet-700 transition-transform ${expanded ? 'rotate-180' : ''}`} /></button>{expanded && <div className="mt-2 border-t border-slate-200 pt-2">{task.description && <p className="text-sm leading-6 text-slate-600">{task.description}</p>}{task.module_id ? <Link to={`/modules?moduleId=${encodeURIComponent(task.module_id)}`} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-violet-800 underline">Open learning module <ArrowRight className="h-4 w-4" /></Link> : <p className="mt-2 text-xs text-slate-500">Suggested learning step based on your profile.</p>}</div>}</div></div></li>; })}</ol>
          </>}
        </article>
      </div>

      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-200/60">
        <div className="flex flex-col gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-200 bg-white text-slate-800 shadow-2xs"><Bot className="h-5 w-5 stroke-[2.5] text-slate-800" /></span><div><h2 className="font-semibold text-slate-900">Career coach</h2><p className="mt-0.5 text-xs text-slate-500">Your private space for career and learning guidance</p></div></div>
          <div className="flex flex-wrap items-center gap-2">
            {conversation && (
              <button
                type="button"
                onClick={() => { setConversation(null); setCoachStatus(''); }}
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
                  className="max-w-60 bg-transparent text-xs font-medium text-slate-900 outline-none cursor-pointer"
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
              <button
                type="button"
                onClick={() => void deleteCurrentConversation(conversation.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs font-semibold text-rose-700 shadow-2xs transition hover:bg-rose-100 hover:border-rose-300 active:scale-95"
                title="Delete this conversation"
                aria-label="Delete this conversation"
              >
                <Trash2 className="h-3.5 w-3.5 stroke-[2.25]" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>
        <div className="max-h-[34rem] min-h-64 space-y-5 overflow-y-auto bg-gradient-to-b from-slate-50/80 to-white p-4 sm:p-6" aria-live="polite">
          {conversation?.messages.map((item) => <div key={item.id} className={`flex ${item.sender === 'user' ? 'justify-end' : 'justify-start'}`}><div className={`w-fit max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-7 shadow-sm sm:max-w-[82%] ${item.sender === 'user' ? 'rounded-br-md bg-violet-700 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-700'}`}><p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] opacity-65">{item.sender === 'user' ? 'You' : item.sender === 'assistant' ? 'Career coach' : 'System'}</p><CoachMessageText text={item.message_text} /></div></div>)}
          {!conversation?.messages.length && <div className="mx-auto max-w-lg py-10 text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-200 bg-white text-slate-800 shadow-xs"><Bot className="h-6 w-6 stroke-[2.5] text-slate-800" /></span><h3 className="mt-4 font-semibold text-slate-900">What would you like to work on?</h3><p className="mt-1 text-sm leading-6 text-slate-500">Ask about your target role, a skill you want to build, or how to prepare for an interview.</p></div>}
          {sending && (
            <div role="status" className="flex items-center gap-2 rounded-xl border border-violet-100 bg-violet-50/80 px-3.5 py-2.5 text-xs font-medium text-violet-800 shadow-2xs">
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
        <form onSubmit={(event) => void sendMessage(event)} className="flex flex-col gap-3 border-t border-slate-200 bg-white p-4 sm:flex-row sm:items-end sm:px-6 sm:py-5"><label htmlFor="coach-message" className="block min-w-0 flex-1 text-xs font-semibold text-slate-700"><RequiredLabel>Message</RequiredLabel><textarea id="coach-message" aria-label="Message the coach" rows={3} maxLength={10000} value={message} onChange={(event) => setMessage(event.target.value)} className="mt-2 block min-h-24 w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-normal leading-6 text-slate-800 shadow-sm outline-none placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100" placeholder="Ask a question or tell me what you’re working toward…" /><span className="mt-1 block text-right text-[11px] font-normal text-slate-400">{message.length}/10,000</span></label><button type="submit" disabled={!message.trim() || sending} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-800 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:mb-6 sm:w-auto">{sending ? 'Sending…' : 'Send message'} <Send className="h-4 w-4" /></button></form>
      </article>
    </section>
  );
}
