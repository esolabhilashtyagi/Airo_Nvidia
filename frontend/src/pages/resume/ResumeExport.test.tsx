// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { resumesApi } from '../../api/resumes';
import { paymentsApi } from '../../api/services';
import { ResumeDetailPage } from './ResumeDetailPage';

vi.mock('../../api/resumes', () => ({
  resumesApi: {
    getResume: vi.fn(),
    getAnalysis: vi.fn(),
    exportResume: vi.fn(),
    getRefinedPreview: vi.fn(),
    exportRefinedResume: vi.fn(),
  },
}));

vi.mock('../../api/services', () => ({
  paymentsApi: {
    atsAccess: vi.fn(),
  },
}));

afterEach(() => cleanup());

const baseResume = {
  id: 'resume-1',
  candidate_profile_id: 'cand-1',
  file_name: 'jordan.pdf',
  file_size_bytes: 1024,
  mime_type: 'application/pdf',
  sha256_hash: 'abc123',
  parsing_status: 'extracted' as const,
  analysis_status: 'completed' as const,
  extraction_error: undefined,
  extraction_confidence: 0.4,
  raw_text: 'Jordan Rivera',
  parsed_data: {
    contact_info: { full_name: 'Jordan Rivera', email: 'jordan@example.com' },
    skills: ['Python'],
    skill_categories: {},
    education: [],
    experience: [],
    projects: [],
    certifications: [],
    publications: [],
    awards: [],
    languages: [],
  },
  versions: [
    {
      id: 'ver-1',
      resume_id: 'resume-1',
      version_number: 1,
      change_summary: 'Initial extraction',
      content: {},
      created_at: '2026-11-30T10:00:00Z',
    },
  ],
  created_at: '2026-11-30T10:00:00Z',
  updated_at: '2026-11-30T10:00:00Z',
};

describe('ResumeDetailPage PDF export & merge preview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resumesApi.getResume).mockResolvedValue(baseResume);
    vi.mocked(resumesApi.getAnalysis).mockResolvedValue(null);
    vi.mocked(paymentsApi.atsAccess).mockResolvedValue({
      has_access: false,
      price_paise: 9900,
      currency: 'INR',
      checkout_configured: false,
    });
    vi.mocked(resumesApi.getRefinedPreview).mockResolvedValue({
      contact: { full_name: 'Jordan Rivera', location: 'Austin, TX' },
      sections: { skills: ['Python', 'Kubernetes'] },
      conflicts: [
        {
          section: 'contact',
          field: 'location',
          profile_value: 'Austin, TX',
          resume_value: 'Remote',
          chosen: 'profile',
        },
      ],
      accepted_enhancements_count: 1,
      extraction_confidence: 0.4,
    });
    vi.mocked(resumesApi.exportRefinedResume).mockResolvedValue({
      blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      filename: 'Jordan_Rivera_standard_resume.pdf',
    });
  });

  it('opens unified Export Resume PDF dialog, shows low-confidence warning and conflicts, and omits .txt draft download', async () => {
    render(
      <MemoryRouter initialEntries={['/resume/resume-1/enhancement']}>
        <Routes>
          <Route path="/resume/:resumeId/enhancement" element={<ResumeDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    const exportBtn = await screen.findByRole('button', { name: /Export Resume PDF/i });
    expect(screen.queryByRole('button', { name: /Download enhanced draft \(\.txt\)/i })).toBeNull();
    fireEvent.click(exportBtn);

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/1 accepted enhancement\(s\) applied/i)).toBeTruthy();
    expect(screen.getByText(/Profile \(chosen\): Austin, TX/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Download refined PDF$/i }));
    await waitFor(() => expect(resumesApi.exportRefinedResume).toHaveBeenCalledTimes(1));
  });
});
