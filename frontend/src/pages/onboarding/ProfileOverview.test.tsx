// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CandidateProfile } from '../../types';

const { generateFromProfile } = vi.hoisted(() => ({ generateFromProfile: vi.fn() }));
vi.mock('../../api/resumes', () => ({ resumesApi: { generateFromProfile } }));
const { resumeTemplateAccess } = vi.hoisted(() => ({ resumeTemplateAccess: vi.fn() }));
vi.mock('../../api/services', () => ({ paymentsApi: { resumeTemplateAccess, createResumeTemplateOrder: vi.fn(), verifyResumeTemplatePayment: vi.fn() } }));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1', full_name: 'Asha Sharma', email: 'asha@example.com' } }),
}));
import { ProfileOverview } from './ProfileOverview';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
beforeEach(() => { resumeTemplateAccess.mockResolvedValue({ has_access: true, checkout_configured: true, price_paise: 50000 }); });

const graduateProfile = {
  id: 'profile-1', user_id: 'user-1', candidate_type: 'student_fresher', sub_category: 'recent_graduate',
  industry_id: 'industry-1', industry: { id: 'industry-1', name: 'Information Technology', slug: 'information-technology', is_active: true, categories: [], job_roles: [] }, target_role: 'Associate AI Engineer',
  total_experience_months: 0, relevant_experience_months: 0, key_skills: ['Python', 'Prompt Engineering'],
  projects: [], certifications: [],
  onboarding_completed: true, onboarding_step: 7, interview_rounds_preferred: ['Technical'],
  interaction_preference: 'text', interview_readiness_score: 0,
  education_history: [{ id: 'edu-1', degree: 'B.Tech', field_of_study: 'Computer Science', institution: 'Example University', end_year: 2026, is_current: false }],
  experience_history: [{ id: 'exp-1', company_name: 'Example Labs', job_title: 'AI Intern', start_date: 'May 2025', end_date: 'Aug 2025', is_current: false, description: 'Built a small internal search prototype.' }],
  target_companies: [],
} as CandidateProfile;

describe('ProfileOverview', () => {
  it('shows graduate education and internship details without implying a current employer', () => {
    render(<ProfileOverview profile={graduateProfile} onEdit={vi.fn()} />);

    expect(screen.getByText('Student / recent graduate')).toBeTruthy();
    expect(screen.getByText('Early career', { selector: 'dd' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Profile avatar' })).toBeTruthy();
    expect(screen.getByText('AI Intern')).toBeTruthy();
    expect(screen.getByText('Example Labs')).toBeTruthy();
    expect(screen.getByText(/B.Tech · Computer Science/)).toBeTruthy();
    expect(screen.queryByText('Current company')).toBeNull();
  });

  it('downloads a resume generated from the saved profile', async () => {
    generateFromProfile.mockResolvedValue({ blob: new Blob(['pdf']), filename: 'candidate-resume.pdf' });
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:profile-resume');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(<ProfileOverview profile={graduateProfile} onEdit={vi.fn()} />);

    await user.click(await screen.findByRole('button', { name: /Academic/ }));
    await user.click(screen.getByRole('button', { name: 'Download PDF' }));

    expect(generateFromProfile).toHaveBeenCalledWith('classic', 'pdf');
    expect(createObjectURL).toHaveBeenCalledOnce();
  });

  it('keeps the standard PDF available without paid templates', async () => {
    resumeTemplateAccess.mockResolvedValue({ has_access: false, checkout_configured: false, price_paise: 0 });
    generateFromProfile.mockResolvedValue({ blob: new Blob(['pdf']), filename: 'candidate-resume.pdf' });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:profile-resume');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const user = userEvent.setup();
    render(<ProfileOverview profile={graduateProfile} onEdit={vi.fn()} />);

    expect(await screen.findByText('Purchases are not available yet.')).toBeTruthy();
    expect(screen.getByText('Coming soon')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Unlock layouts/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Academic/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Download PDF' }));

    expect(generateFromProfile).toHaveBeenCalledWith('standard', 'pdf');
  });

  it('shows name and email in header, deduplicates company target role, and links empty sections to editor', async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    render(
      <ProfileOverview
        profile={{
          ...graduateProfile,
          interview_rounds_preferred: ['Technical', 'Technical'],
          target_companies: [
            { id: 'tc-1', company: { id: 'c-1', name: 'Google' } as never, target_role: 'Associate AI Engineer' },
          ] as never,
        }}
        onEdit={onEdit}
      />,
    );

    expect(screen.getByText('Asha Sharma')).toBeTruthy();
    expect(screen.getByText('asha@example.com')).toBeTruthy();
    expect(screen.getByText('Google')).toBeTruthy();
    expect(screen.queryByText(/Google · Associate AI Engineer/)).toBeNull();
    expect(screen.getByText('Technical')).toBeTruthy();

    const addButtons = screen.getAllByRole('button', { name: 'Add in editor' });
    expect(addButtons.length).toBeGreaterThan(0);
    await user.click(addButtons[0]);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
