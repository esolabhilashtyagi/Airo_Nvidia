// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

  it('updates suggested skills when the target role changes', async () => {
    render(
      <MemoryRouter initialEntries={['/question-bank']}>
        <QuestionBankPage />
      </MemoryRouter>,
    );

    const companyInput = await screen.findByPlaceholderText(/Click or type to pick company/i);
    fireEvent.change(companyInput, { target: { value: 'Google' } });
    fireEvent.click(screen.getByRole('button', { name: /Next: Select Role/i }));

    const roleInput = await screen.findByPlaceholderText(/Click or type to pick role/i);
    fireEvent.change(roleInput, { target: { value: 'Financial Analyst' } });
    fireEvent.click(screen.getByRole('button', { name: /Next: Experience/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next: Skills/i }));

    const skillsInput = (await screen.findByPlaceholderText(/Financial Modeling/i)) as HTMLInputElement;
    expect(skillsInput.value).toContain('Financial Modeling');

    fireEvent.click(screen.getByRole('button', { name: '2 Role Target profile' }));
    const roleInputAgain = await screen.findByPlaceholderText(/Click or type to pick role/i);
    fireEvent.change(roleInputAgain, { target: { value: 'DevOps Engineer' } });
    fireEvent.click(screen.getByRole('button', { name: /Next: Experience/i }));
    fireEvent.click(screen.getByRole('button', { name: /Next: Skills/i }));

    const updatedSkillsInput = (await screen.findByPlaceholderText(/Financial Modeling/i)) as HTMLInputElement;
    expect(updatedSkillsInput.value).toContain('Kubernetes');

    const addSkillInput = screen.getByPlaceholderText(/Add a skill/i);
    fireEvent.change(addSkillInput, { target: { value: 'Helm' } });
    fireEvent.click(screen.getByRole('button', { name: /Add skill/i }));
    expect(updatedSkillsInput.value).toContain('Helm');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Helm' }));
    expect(updatedSkillsInput.value).not.toContain('Helm');
  });
});
