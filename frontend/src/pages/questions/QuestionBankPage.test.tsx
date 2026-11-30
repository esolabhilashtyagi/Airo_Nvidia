// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QuestionBankPage } from './QuestionBankPage';

vi.mock('../../api/client', () => ({
  apiClient: vi.fn().mockResolvedValue([]),
}));

vi.mock('../../api/services', () => ({
  questionsApi: {
    getTaxonomy: vi.fn().mockResolvedValue({
      categories: [], job_roles: [], subjects: [], topics: [],
      skills: [], experience_levels: [], interview_rounds: [], companies: [],
    }),
    listQuestions: vi.fn().mockResolvedValue([]),
    getHistory: vi.fn().mockResolvedValue([]),
  },
  companyIntelApi: {
    listCompanies: vi.fn().mockResolvedValue([{ name: 'Google', question_count: 5 }]),
    listRoles: vi.fn().mockResolvedValue(['Software Engineer']),
    listCategories: vi.fn().mockResolvedValue(['System Design']),
    listQuestions: vi.fn().mockResolvedValue([]),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('QuestionBankPage (U7)', () => {
  it('prefills search from ?q= URL param and does not auto-select a question on load', async () => {
    render(
      <MemoryRouter initialEntries={['/question-bank?q=RAG']}>
        <QuestionBankPage />
      </MemoryRouter>,
    );

    const searchInput = (await screen.findByPlaceholderText(/Search/i)) as HTMLInputElement;
    expect(searchInput.value).toBe('RAG');
    expect(screen.queryByText(/View reference answer/i)).toBeNull();
  });
});
