// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminConsolePage } from './AdminConsolePage';
import { ModuleManagementPage } from './ModuleManagementPage';
import { QuestionManagementPage } from './QuestionManagementPage';
import { QuestionTaxonomyPage } from './QuestionTaxonomyPage';

const mocks = vi.hoisted(() => ({
  getStats: vi.fn(),
  listUsers: vi.fn(),
  manageModules: vi.fn(),
  manageQuestions: vi.fn(),
  listTaxonomy: vi.fn(),
  listIndustries: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'cand-1', email: 'cand@example.com', full_name: 'Candidate', role: 'candidate' },
    loading: false,
  }),
}));

vi.mock('../../api/services', () => ({
  adminApi: {
    getStats: mocks.getStats,
    listUsers: mocks.listUsers,
  },
  modulesApi: {
    manage: mocks.manageModules,
  },
  questionsApi: {
    manage: mocks.manageQuestions,
  },
  questionTaxonomyApi: {
    list: mocks.listTaxonomy,
  },
}));

vi.mock('../../api/candidates', () => ({
  industriesApi: {
    listIndustries: mocks.listIndustries,
  },
}));

describe('Admin pages role guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('makes no admin API calls and redirects to /dashboard for candidates', () => {
    const pages = [
      { path: '/admin', element: <AdminConsolePage /> },
      { path: '/admin/modules', element: <ModuleManagementPage /> },
      { path: '/admin/questions', element: <QuestionManagementPage /> },
      { path: '/admin/question-taxonomy', element: <QuestionTaxonomyPage /> },
    ];

    for (const page of pages) {
      const { getByText, unmount } = render(
        <MemoryRouter initialEntries={[page.path]}>
          <Routes>
            <Route path={page.path} element={page.element} />
            <Route path="/dashboard" element={<div>Candidate Dashboard</div>} />
          </Routes>
        </MemoryRouter>
      );
      expect(getByText('Candidate Dashboard')).toBeTruthy();
      unmount();
    }

    expect(mocks.getStats).not.toHaveBeenCalled();
    expect(mocks.listUsers).not.toHaveBeenCalled();
    expect(mocks.manageModules).not.toHaveBeenCalled();
    expect(mocks.manageQuestions).not.toHaveBeenCalled();
    expect(mocks.listTaxonomy).not.toHaveBeenCalled();
    expect(mocks.listIndustries).not.toHaveBeenCalled();
  });
});
