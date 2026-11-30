// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { modulesApi } from '../../api/services';
import { ModulesPage } from './ModulesPage';

vi.mock('../../api/services', () => ({
  modulesApi: {
    listModules: vi.fn(),
    completeLesson: vi.fn(),
    enroll: vi.fn(),
  },
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'candidate@example.com' },
  }),
}));

afterEach(() => cleanup());

const modules = [
  { id: 'module-1', title: 'First module', description: 'First description', difficulty: 'Beginner', duration_minutes: 10, completion_percentage: 0, progress_status: 'not_started', lessons: [], completed_lesson_ids: [] },
  { id: 'module-2', title: 'Second module', description: 'Second description', difficulty: 'Intermediate', duration_minutes: 20, completion_percentage: 0, progress_status: 'not_started', lessons: [], completed_lesson_ids: [] },
] as never;

describe('ModulesPage behavior', () => {
  it('does not auto-select a module on initial load and hides subtopic count dropdown', async () => {
    vi.mocked(modulesApi.listModules).mockResolvedValue(modules);
    render(
      <MemoryRouter initialEntries={['/modules']}>
        <Routes><Route path="/modules" element={<ModulesPage />} /></Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('First module')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'First module' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Second module' })).toBeNull();
    expect(screen.queryByLabelText('Subtopic count')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Generate Your Custom Learning Module' })).toBeTruthy();
  });

  it('selects the module when its query parameter changes in the current session', async () => {
    vi.mocked(modulesApi.listModules).mockResolvedValue(modules);

    render(
      <MemoryRouter initialEntries={['/modules?moduleId=module-1']}>
        <Link to="/modules?moduleId=module-2">Open second module</Link>
        <Routes><Route path="/modules" element={<ModulesPage />} /></Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'First module' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Open second module' }));

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Second module' })).toBeTruthy());
  });

  it('uses user-scoped v2 localStorage keys and clears legacy v1 keys', async () => {
    localStorage.setItem('aairo_explored_topics_v1', JSON.stringify([{ topic: 'Old' }]));
    localStorage.setItem('aairo_dismissed_modules_v1', JSON.stringify(['module-1']));
    vi.mocked(modulesApi.listModules).mockResolvedValue(modules);
    render(
      <MemoryRouter initialEntries={['/modules']}>
        <Routes><Route path="/modules" element={<ModulesPage />} /></Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('First module')).toBeTruthy();
    expect(localStorage.getItem('aairo_explored_topics_v1')).toBeNull();
    expect(localStorage.getItem('aairo_dismissed_modules_v1')).toBeNull();
  });
});
