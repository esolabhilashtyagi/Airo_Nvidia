// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { Sidebar } from './components/common/Sidebar';
import { MemoryRouter } from 'react-router-dom';

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
  localStorage.clear();
});

describe('application routes', () => {
  it('renders the sign-in screen and navigates to registration', async () => {
    window.history.replaceState({}, '', '/login');
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Welcome Back!' })).toBeTruthy();
    await user.click(screen.getByRole('link', { name: 'Create an account' }));
    expect(await screen.findByRole('heading', { name: /Create Your Candidate Account/i })).toBeTruthy();
  });

  it('requires manually entered credentials and does not offer demo account login', async () => {
    window.history.replaceState({}, '', '/login');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Welcome Back!' })).toBeTruthy();
    expect((screen.getByPlaceholderText('Enter your email address') as HTMLInputElement).value).toBe('');
    expect((screen.getByPlaceholderText('Enter your password') as HTMLInputElement).value).toBe('');
    expect(screen.queryByRole('button', { name: 'Candidate' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Admin' })).toBeNull();
  });

  it('creates an account without signing in until credentials are entered manually', async () => {
    window.history.replaceState({}, '', '/register');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      data: { id: 'candidate-id', email: 'new@example.com', full_name: 'New Candidate', role: 'candidate' },
    }), { status: 201, headers: { 'Content-Type': 'application/json' } }));
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole('heading', { name: /Create Your Candidate Account/i });
    await user.type(screen.getByPlaceholderText('Enter your full name'), 'New Candidate');
    await user.type(screen.getByPlaceholderText('Enter your email address'), 'new@example.com');
    await user.type(screen.getByPlaceholderText('Create a password'), 'ZzNewCandidate785!');
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(await screen.findByText('Account created. Enter your email and password to sign in.')).toBeTruthy();
    expect((screen.getByPlaceholderText('Enter your email address') as HTMLInputElement).value).toBe('new@example.com');
    expect((screen.getByPlaceholderText('Enter your password') as HTMLInputElement).value).toBe('');
    expect((screen.getByPlaceholderText('Enter your password') as HTMLInputElement).autocomplete).toBe('new-password');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/auth/register');
    expect(localStorage.getItem('aairo_access_token')).toBeNull();
  });

  it('requires authentication before showing the dashboard', async () => {
    window.history.replaceState({}, '', '/dashboard');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Welcome Back!' })).toBeTruthy();
  });

  it('clears saved tokens and does not automatically restore an earlier account', async () => {
    window.history.replaceState({}, '', '/dashboard');
    localStorage.setItem('aairo_access_token', 'previous-account-token');
    localStorage.setItem('aairo_refresh_token', 'previous-account-refresh-token');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Welcome Back!' })).toBeTruthy();
    expect(localStorage.getItem('aairo_access_token')).toBeNull();
    expect(localStorage.getItem('aairo_refresh_token')).toBeNull();
  });

  it('renders the sidebar under the shared auth provider without hook errors', async () => {
    render(
      <AuthProvider>
        <MemoryRouter>
          <Sidebar />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(screen.getByText('Overview')).toBeTruthy();
    expect(screen.getByText('Preparation')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Dashboard/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Learning Hub/ })).toBeNull();
    screen.getByRole('button', { name: /My Learning/ }).click();
    expect(await screen.findByRole('link', { name: /Learning Hub/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Settings/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Sign Out/ })).toBeNull();
    screen.getByRole('button', { name: /Open account menu/ }).click();
    expect(await screen.findByRole('link', { name: /My Profile/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Sign Out/ })).toBeTruthy();
  });

  it('sets per-route document.title and renders polished 404 page for unknown routes', async () => {
    window.history.replaceState({}, '', '/does-not-exist');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(screen.queryByText(/planned for a later implementation phase/i)).toBeNull();
    expect(document.title).toBe('Candidate Dashboard AAIRO');
  });
});
