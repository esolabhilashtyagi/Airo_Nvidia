// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TestingPage } from './TestingPage';

vi.mock('../../api/candidates', () => ({
  industriesApi: {
    listIndustries: vi.fn().mockResolvedValue([
      {
        id: 'ind-1',
        name: 'Information Technology',
        job_roles: [{ id: 'role-1', title: 'Associate AI Engineer' }],
      },
    ]),
  },
}));

vi.mock('../../api/services', () => ({
  testingApi: {
    getHistory: vi.fn().mockResolvedValue([]),
    suggestTopics: vi.fn().mockResolvedValue({ suggestions: [] }),
    configure: vi.fn(),
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'test@example.com' },
    profile: {
      id: 'prof-1',
      industry_id: 'ind-1',
      target_role: 'Associate AI Engineer',
      target_companies: [{ company_name: 'Google', interview_stages: ['AI Design'] }],
    },
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('TestingPage configuration UX (U5B)', () => {
  it('starts industry and role unselected, defaults Questions to 10, shows live summary, and supports Other interview round', async () => {
    render(
      <MemoryRouter initialEntries={['/testing?topic=RAG']}>
        <TestingPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Configure your assessment' })).toBeTruthy();

    const industrySelect = screen.getByLabelText(/Industry/i) as HTMLSelectElement;
    const roleSelect = screen.getByLabelText(/Job role/i) as HTMLSelectElement;
    expect(industrySelect.value).toBe('');
    expect(roleSelect.value).toBe('');

    const questionsInput = screen.getByLabelText('Questions') as HTMLInputElement;
    expect(questionsInput.value).toBe('10');

    expect(screen.getByText(/Total marks:/i).parentElement?.textContent).toContain('100');
    expect(screen.getByText(/2\.0 min\/Q/i)).toBeTruthy();

    const submitBtn = screen.getByRole('button', { name: 'Prepare assessment' }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
    expect(submitBtn.getAttribute('aria-describedby')).toBe('configure-missing-fields');

    const roundSelect = screen.getByLabelText('Interview round') as HTMLSelectElement;
    expect(Array.from(roundSelect.options).some((o) => o.value === 'AI Design')).toBe(true);
    fireEvent.change(roundSelect, { target: { value: '__other__' } });
    expect(screen.getByLabelText('Custom interview round')).toBeTruthy();

    fireEvent.change(questionsInput, { target: { value: '30' } });
    expect(await screen.findByText(/Tight pace: under 1\.0 min per question/i)).toBeTruthy();
  });
});
