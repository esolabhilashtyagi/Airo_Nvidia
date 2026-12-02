// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const { coachApi, modulesApi } = vi.hoisted(() => ({
  coachApi: {
    getSkillGap: vi.fn(), listConversations: vi.fn(), getConversation: vi.fn(), chat: vi.fn(),
    generateRoadmap: vi.fn(), deleteConversation: vi.fn(), searchResources: vi.fn(),
  },
  modulesApi: { getActiveRoadmap: vi.fn(), toggleRoadmapTask: vi.fn() },
}));

vi.mock('../../api/services', () => ({ coachApi, modulesApi }));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ profile: { target_role: 'Software Engineer' } }),
}));
import { CoachPage } from './CoachPage';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('CoachPage conversation flow', () => {
  it('keeps the coaching workspace loaded when a new conversation is created', async () => {
    coachApi.getSkillGap.mockResolvedValue({
      strong_skills: [], weak_skills: [], missing_skills: [], technical_gaps: [], domain_gaps: [],
      self_reported_skills: [], skill_evidence: {}, evidence_sources: [], learning_priorities: [],
      coach_summary: 'Profile-based coaching summary', ai_status: 'unavailable',
    });
    modulesApi.getActiveRoadmap.mockResolvedValue(null);
    coachApi.listConversations.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: 'conversation-1', title: 'hi', updated_at: '2026-11-20T00:00:00Z' },
    ]);
    coachApi.chat.mockResolvedValue({ conversation_id: 'conversation-1', reply: 'Hello! What role are you working toward?', ai_status: 'ai_generated', suggested_actions: [] });
    coachApi.generateRoadmap.mockResolvedValue(null);
    coachApi.getConversation.mockResolvedValue({ id: 'conversation-1', title: 'hi', messages: [
      { id: 'message-1', sender: 'user', message_text: 'hi', created_at: '2026-11-20T00:00:00Z' },
      { id: 'message-2', sender: 'assistant', message_text: 'Hello! **What role** are you working toward?\n1. **First step**\n2. Second step', created_at: '2026-11-20T00:00:01Z' },
    ] });

    const user = userEvent.setup();
    render(<MemoryRouter><CoachPage /></MemoryRouter>);
    await screen.findByText('Profile-based coaching summary');
    await user.type(screen.getByRole('textbox', { name: 'Message the coach' }), 'hi');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('What role')).toBeTruthy();
    expect(screen.queryByText('Top learning resources')).toBeNull();
    expect(screen.getByText('What role').tagName).toBe('STRONG');
    expect(screen.getByText('First step').closest('ol')).toBeTruthy();
    expect(screen.queryByText(/\*\*What role\*\*/)).toBeNull();
    expect(screen.getByLabelText('Message the coach').className).toContain('w-full');
    expect(screen.queryByText('Loading your coaching workspace…')).toBeNull();
    expect(coachApi.getSkillGap).toHaveBeenCalledTimes(1);
    expect(modulesApi.getActiveRoadmap).toHaveBeenCalledTimes(1);
    expect(coachApi.generateRoadmap).toHaveBeenCalledTimes(1);
  });

  it('keeps the saved message and offers a retry when the coach is unavailable', async () => {
    coachApi.getSkillGap.mockResolvedValue({
      coach_summary: 'Profile summary', self_reported_skills: [], learning_priorities: [],
      strong_skills: [], weak_skills: [], missing_skills: [], technical_gaps: [], domain_gaps: [], skill_evidence: {}, evidence_sources: [],
    });
    modulesApi.getActiveRoadmap.mockResolvedValue(null);
    coachApi.generateRoadmap.mockRejectedValue(new Error('temporarily unavailable'));
    coachApi.listConversations.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'conversation-1', title: 'hi' }]);
    coachApi.chat.mockResolvedValue({ conversation_id: 'conversation-1', reply: null, ai_status: 'unavailable', suggested_actions: [] });
    coachApi.getConversation.mockResolvedValue({ id: 'conversation-1', title: 'hi', messages: [
      { id: 'message-1', sender: 'user', message_text: 'hi', created_at: '2026-11-20T00:00:00Z' },
    ] });
    const user = userEvent.setup();
    render(<MemoryRouter><CoachPage /></MemoryRouter>);
    await user.type(await screen.findByRole('textbox', { name: 'Message the coach' }), 'hi');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText(/Your message was saved/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry response' })).toBeTruthy();
  });

  it('renders interactive roadmap stepper, optimistic toggle with undo, lazy resources, and Ask coach', async () => {
    sessionStorage.clear();
    localStorage.clear();
    coachApi.getSkillGap.mockResolvedValue({
      strong_skills: ['Python'], weak_skills: [], missing_skills: [], technical_gaps: [], domain_gaps: [],
      self_reported_skills: ['Python'], skill_evidence: {}, evidence_sources: [], learning_priorities: [],
      coach_summary: 'Summary', ai_status: 'unavailable',
    });
    coachApi.listConversations.mockResolvedValue([]);
    modulesApi.getActiveRoadmap.mockResolvedValue({
      id: 'roadmap-1',
      candidate_profile_id: 'profile-1',
      title: 'AI Engineer Path',
      description: 'Focused milestones',
      status: 'active',
      is_stale: true,
      tasks: [
        { id: 'task-1', roadmap_id: 'roadmap-1', title: 'RAG Evaluation', description: 'Learn RAGAS', module_id: 'mod-1', order_index: 1, is_completed: false },
        { id: 'task-2', roadmap_id: 'roadmap-1', title: 'Vector Indexing', description: 'HNSW basics', module_id: null, order_index: 2, is_completed: true },
      ],
    });
    modulesApi.toggleRoadmapTask.mockResolvedValue({ id: 'task-1', is_completed: true });
    coachApi.searchResources.mockResolvedValue({
      topic: 'RAG Evaluation',
      target_role: 'Software Engineer',
      videos: [{ title: 'RAGAS Deep Dive', url: 'https://example.com/v1', channel: 'AI', view_count: 100, source: 'youtube' }],
      articles: [{ title: 'Evaluating RAG', url: 'https://example.com/a1', citation_count: 10, source: 'arxiv' }],
      article_status: 'ok',
      video_status: 'ok',
      ranking_notes: { articles: '', videos: '' },
    });

    const user = userEvent.setup();
    render(<MemoryRouter><CoachPage /></MemoryRouter>);

    expect(await screen.findByText('AI Engineer Path')).toBeTruthy();
    expect(screen.getByText('1 / 2 completed (50%)')).toBeTruthy();
    expect(screen.getByText(/profile was updated after this roadmap was built/i)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'RAG Evaluation' }));
    expect(await screen.findByText('RAGAS Deep Dive')).toBeTruthy();
    expect(screen.getByText('Evaluating RAG')).toBeTruthy();
    expect(coachApi.searchResources).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Ask coach' }));
    expect((screen.getByRole('textbox', { name: 'Message the coach' }) as HTMLTextAreaElement).value).toBe('Help me with roadmap step: RAG Evaluation');

    await user.click(screen.getByLabelText('Complete RAG Evaluation'));
    expect(await screen.findByText('Undo')).toBeTruthy();
    expect(modulesApi.toggleRoadmapTask).toHaveBeenCalledWith('task-1');
  });
});
