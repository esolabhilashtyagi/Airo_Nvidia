import { apiClient } from './client';
import type {
  AssessmentAttempt, AssessmentResult, DashboardOverview,
  InterviewReport, MockInterviewSession, Module, Question, QuestionPracticeHistory, Roadmap,
  CompanyInterviewQuestion, CompanySummary, CompanyBlueprint
} from '../types';

export const systemApi = {
  getAiStatus: async () => apiClient<{ provider: string; model: string; configured: boolean }>('/system/ai-status'),
  getNotifications: async () => apiClient<Array<{ id: string; title: string; message: string; type: string; is_read: boolean; link_url?: string | null; created_at: string }>>('/system/notifications'),
  markNotificationRead: async (id: string) => apiClient<{ id: string; is_read: boolean }>(`/system/notifications/${id}/read`, { method: 'PATCH' }),
};

export const paymentsApi = {
  atsAccess: async () => apiClient<{ has_access: boolean; price_paise: number; currency: string; checkout_configured: boolean }>('/payments/ats-access'),
  createAtsOrder: async () => apiClient<{ order_id: string; key_id: string; amount_paise: number; currency: string }>('/payments/ats-access/order', { method: 'POST' }),
  verifyAtsPayment: async (payload: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => apiClient<{ has_access: boolean; status: string }>('/payments/ats-access/verify', { method: 'POST', body: JSON.stringify(payload) }),
  resumeTemplateAccess: async () => apiClient<{ has_access: boolean; price_paise: number; currency: string; checkout_configured: boolean }>('/payments/resume-templates'),
  createResumeTemplateOrder: async () => apiClient<{ order_id: string; key_id: string; amount_paise: number; currency: string }>('/payments/resume-templates/order', { method: 'POST' }),
  verifyResumeTemplatePayment: async (payload: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => apiClient<{ has_access: boolean; status: string }>('/payments/resume-templates/verify', { method: 'POST', body: JSON.stringify(payload) }),
};

export const questionsApi = {
  listQuestions: async (params: Record<string, any> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.append(k, String(v));
    });
    return apiClient<Question[]>(`/questions?${query.toString()}`);
  },

  taxonomy: async () => apiClient<{
    categories: Array<{ id: string; name: string }>;
    job_roles: Array<{ id: string; title: string }>;
    subjects: Array<{ id: string; name: string }>;
    topics: Array<{ id: string; name: string; subject_id: string }>;
    skills: Array<{ id: string; name: string }>;
    experience_levels: Array<{ id: string; name: string }>;
    interview_rounds: Array<{ id: string; name: string }>;
    companies: Array<{ id: string; name: string }>;
  }>('/question-taxonomy'),
  history: async (page = 1, limit = 20) => apiClient<QuestionPracticeHistory[]>(`/questions/history?page=${page}&limit=${limit}`),

  getQuestion: async (id: string) => {
    return apiClient<Question>(`/questions/${id}`);
  },

  toggleBookmark: async (id: string) => {
    return apiClient<{ is_bookmarked: boolean }>(`/questions/${id}/bookmark`, {
      method: 'POST',
    });
  },

  practiceQuestion: async (id: string, user_response: string) => {
    return apiClient<import('../types').QuestionPracticeResult>(`/questions/${id}/practice`, {
      method: 'POST',
      body: JSON.stringify({ user_response }),
    });
  },

  manage: async (params: Record<string, string | number | null | undefined> = {}) => {
    const query = new URLSearchParams();
    const filters: Record<string, unknown> = { page: 1, limit: 50, ...params };
    Object.entries(filters).forEach(([key, value]) => {
      if (value === undefined || value === null || (typeof value === 'string' && value.length === 0)) return;
      query.set(key, String(value));
    });
    return apiClient<Question[]>(`/questions/manage?${query.toString()}`);
  },

  create: async (payload: Record<string, unknown>) => apiClient<Question>('/questions', {
    method: 'POST', body: JSON.stringify(payload),
  }),

  generateDraft: async (payload: Record<string, unknown>) => apiClient<Question>('/questions/manage/ai-draft', {
    method: 'POST', body: JSON.stringify(payload),
  }),

  review: async (id: string, decision: 'approved' | 'rejected') => apiClient<Question>(`/questions/manage/${id}/review`, {
    method: 'POST', body: JSON.stringify({ decision }),
  }),

  submitForReview: async (id: string) => apiClient<Question>(`/questions/manage/${id}/submit`, { method: 'POST' }),
  publish: async (id: string) => apiClient<Question>(`/questions/manage/${id}/publish`, { method: 'POST' }),
  versions: async (id: string) => apiClient<Question[]>(`/questions/manage/${id}/versions`),
  restoreVersion: async (id: string, versionId: string) => apiClient<Question>(`/questions/manage/${id}/restore/${versionId}`, { method: 'POST' }),

  archive: async (id: string) => apiClient<void>(`/questions/manage/${id}`, { method: 'DELETE' }),
};

export const companyIntelApi = {
  listQuestions: async (params: Record<string, any> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.append(k, String(v));
    });
    return apiClient<CompanyInterviewQuestion[]>(`/questions/company-intel?${query.toString()}`);
  },

  listCompanies: async () => apiClient<CompanySummary[]>('/questions/company-intel/companies'),

  listRoles: async (company?: string) =>
    apiClient<string[]>(`/questions/company-intel/roles${company ? `?company=${encodeURIComponent(company)}` : ''}`),

  discoverRoleSkills: async (role: string, company?: string) => {
    const query = new URLSearchParams({ role });
    if (company) query.set('company', company);
    return apiClient<string[]>(`/questions/company-intel/role-skills?${query.toString()}`);
  },

  discoverIndustryRoles: async (industry: string, company?: string) => {
    const query = new URLSearchParams({ industry });
    if (company) query.set('company', company);
    return apiClient<string[]>(`/questions/company-intel/industry-roles?${query.toString()}`);
  },

  listCategories: async (company?: string) =>
    apiClient<string[]>(`/questions/company-intel/categories${company ? `?company=${encodeURIComponent(company)}` : ''}`),

  getBlueprint: async (companyName: string, role = 'Software Development Engineer', yoe = 3.5) =>
    apiClient<CompanyBlueprint>(`/questions/company-intel/blueprint/${encodeURIComponent(companyName)}?role=${encodeURIComponent(role)}&yoe=${yoe}`),

  getQuestion: async (id: string) => apiClient<CompanyInterviewQuestion>(`/questions/company-intel/${id}`),

  practiceQuestion: async (question_id: string, user_response: string) =>
    apiClient<import('../types').QuestionPracticeResult>('/questions/company-intel/practice', {
      method: 'POST',
      body: JSON.stringify({ question_id, user_response }),
    }),

  generateDorks: async (payload: { company: string; role?: string; yoe?: number; skills?: string[] }) =>
    apiClient<import('../types').DynamicDorks>('/questions/company-intel/generate-dorks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  synthesizeRoundQuestions: async (payload: { company: string; role?: string; yoe?: number; round_number?: number; skills?: string[] }) =>
    apiClient<import('../types').SynthesizedRoundQuestion[]>('/questions/company-intel/round-questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  triggerLiveScrape: async (payload: {
    company: string;
    industry?: string;
    role?: string;
    yoe?: number;
    skills?: string[];
    round_number?: number;
    difficulty?: string;
    platforms?: string[];
    keyword?: string;
    limit?: number;
    max_pages?: number;
  }) =>
    apiClient<any>('/questions/company-intel/live-scrape', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const questionTaxonomyApi = {
  list: async (kind: string, search = '', filters: { industry_id?: string; parent_id?: string } = {}) => {
    const query = new URLSearchParams({ page: '1', limit: '100', search });
    if (filters.industry_id) query.set('industry_id', filters.industry_id);
    if (filters.parent_id) query.set('parent_id', filters.parent_id);
    return apiClient<Array<Record<string, any>>>(`/question-taxonomy/manage/${kind}?${query}`);
  },
  create: async (payload: Record<string, unknown>) => apiClient<Record<string, any>>('/question-taxonomy/manage', { method: 'POST', body: JSON.stringify(payload) }),
  update: async (kind: string, id: string, payload: Record<string, unknown>) => apiClient<Record<string, any>>(`/question-taxonomy/manage/${kind}/${id}`, { method: 'PATCH', body: JSON.stringify({ ...payload, kind }) }),
  deactivate: async (kind: string, id: string) => apiClient<Record<string, any>>(`/question-taxonomy/manage/${kind}/${id}`, { method: 'DELETE' }),
  setActive: async (kind: string, id: string, active: boolean) => apiClient<Record<string, any>>(`/question-taxonomy/manage/${kind}/${id}/active?active=${active}`, { method: 'PATCH' }),
};

export const modulesApi = {
  manage: async () => apiClient<Module[]>('/modules/manage'),
  createDraft: async (data: Record<string, unknown>) => apiClient<Module>('/modules/manage', { method: 'POST', body: JSON.stringify(data) }),
  updateManaged: async (id: string, data: Record<string, unknown>) => apiClient<Module>(`/modules/manage/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  addLesson: async (id: string, data: Record<string, unknown>) => apiClient(`/modules/manage/${id}/lessons`, { method: 'POST', body: JSON.stringify(data) }),
  updateLesson: async (moduleId: string, lessonId: string, data: Record<string, unknown>) => apiClient(`/modules/manage/${moduleId}/lessons/${lessonId}`, { method: 'PATCH', body: JSON.stringify(data) }),
  archiveLesson: async (moduleId: string, lessonId: string) => apiClient(`/modules/manage/${moduleId}/lessons/${lessonId}`, { method: 'DELETE' }),
  deleteManaged: async (id: string) => apiClient<void>(`/modules/manage/${id}`, { method: 'DELETE' }),
  listModules: async (params?: { q?: string; status?: string; limit?: number; offset?: number; sort?: string }) => {
    const query = new URLSearchParams();
    if (params?.q) query.set('q', params.q);
    if (params?.status) query.set('status', params.status);
    if (params?.limit !== undefined) query.set('limit', String(params.limit));
    if (params?.offset !== undefined) query.set('offset', String(params.offset));
    if (params?.sort) query.set('sort', params.sort);
    const qs = query.toString();
    return apiClient<Module[]>(qs ? `/modules?${qs}` : '/modules');
  },

  getModuleDetail: async (id: string) => {
    return apiClient<Module>(`/modules/${id}`);
  },

  enroll: async (id: string) => apiClient<Module>(`/modules/${id}/enroll`, { method: 'POST' }),

  completeLesson: async (moduleId: string, lessonId: string) => {
    return apiClient<Module>(`/modules/${moduleId}/lessons/${lessonId}/complete`, {
      method: 'POST',
    });
  },

  getActiveRoadmap: async () => {
    return apiClient<Roadmap | null>('/modules/roadmap/active');
  },

  toggleRoadmapTask: async (taskId: string) => {
    return apiClient<any>(`/modules/roadmap/tasks/${taskId}/toggle`, {
      method: 'POST',
    });
  },
  removeRoadmapTask: async (taskId: string) => apiClient<{ id: string }>(`/modules/roadmap/tasks/${taskId}`, { method: 'DELETE' }),

  exploreTopic: async (broad_topic: string, subtopic_count?: number) => {
    return apiClient<{
      broad_topic: string;
      target_role: string;
      overview: string;
      ai_generated: boolean;
      subtopics: Array<{
        order_index: number;
        title: string;
        summary: string;
        estimated_minutes: number;
        key_concepts: string[];
        blogs: Array<{ title: string; url: string; source: string; resource_type: string; metadata?: string }>;
        courses: Array<{ title: string; url: string; source: string; resource_type: string; metadata?: string }>;
        videos: Array<{ title: string; url: string; source: string; resource_type: string; metadata?: string }>;
      }>;
    }>('/modules/explore-topic', {
      method: 'POST',
      body: JSON.stringify(subtopic_count !== undefined ? { broad_topic, subtopic_count } : { broad_topic }),
    });
  },
};

export const coachApi = {
  getSkillGap: async () => {
    return apiClient<{
      strong_skills: string[];
      weak_skills: string[];
      missing_skills: string[];
      technical_gaps: string[];
      domain_gaps: string[];
      self_reported_skills: string[];
      skill_evidence: Record<string, string>;
      evidence_sources: string[];
      learning_priorities: any[];
      coach_summary: string;
      ai_status: string;
    }>('/coach/skill-gap');
  },

  generateRoadmap: async () => {
    return apiClient<Roadmap>('/coach/roadmap/generate', {
      method: 'POST',
    });
  },

  chat: async (message: string, conversation_id?: string) => {
    return apiClient<{
      conversation_id: string;
      reply: string | null;
      suggested_actions: string[];
      ai_status: string;
    }>('/coach/chat', {
      method: 'POST',
      body: JSON.stringify({ message, conversation_id }),
    });
  },
  listConversations: async () => apiClient<Array<{ id: string; title: string; updated_at: string }>>('/coach/conversations'),
  getConversation: async (id: string) => apiClient<{
    id: string;
    title: string;
    messages: Array<{ id: string; sender: 'user' | 'assistant' | 'system'; message_text: string; created_at: string }>;
  }>(`/coach/conversations/${id}`),
  deleteConversation: async (id: string) => apiClient<{ deleted: boolean }>(`/coach/conversations/${id}`, {
    method: 'DELETE',
  }),
  searchResources: async (topic: string, targetRole: string, recentYears?: number) => {
    const query = new URLSearchParams({ topic, target_role: targetRole });
    if (recentYears) query.set('recent_years', String(recentYears));
    return apiClient<{
      topic: string; target_role: string;
      articles: Array<{ title: string; url: string; publication_year?: number | null; citation_count: number; source: string }>;
      blogs?: Array<{ title: string; url: string; source: string; resource_type?: string }>;
      article_status: string;
      videos: Array<{ title: string; url: string; channel: string; published_at?: string | null; view_count: number; source: string }>;
      video_status: string; ranking_notes: { articles: string; videos: string };
    }>(`/coach/resources?${query.toString()}`);
  },
};

export const testingApi = {
  suggestTopics: async (subject: string, industry?: string, jobRole?: string) => {
    const query = new URLSearchParams({ subject });
    if (industry?.trim()) query.set('industry', industry.trim());
    if (jobRole?.trim()) query.set('job_role', jobRole.trim());
    return apiClient<{ suggestions: Array<{ subject: string; topic: string; rationale: string; source: string; understanding_percentage?: number | null; evidence_status: string; suggested_difficulty: string }>; ai_status: string; target_role?: string | null }>(`/testing/suggestions?${query.toString()}`);
  },
  generateQuiz: async (topic: string, numQuestions: number) => apiClient<{
    topic: string; assessment_id: string; attempt_id: string; started_at: string; ends_at: string;
    duration_minutes?: number; total_questions?: number; questions: Array<{ id: string; question_text: string; source_provenance: string }>; saved_answers?: Array<{ question_id: string; selected_options: string[]; text_response?: string | null; is_marked_for_review: boolean }>;
    generated_count: number; based_on_approved: number; suggested_difficulty: string;
  }>('/testing/quiz', { method: 'POST', body: JSON.stringify({ topic, num_questions: numQuestions }) }),
  configure: async (config: any) => {
    return apiClient<any>('/testing/configure', {
      method: 'POST',
      body: JSON.stringify(config),
    });
  },

  startAssessment: async (assessmentId: string) => {
    return apiClient<{
      attempt_id: string;
      assessment_id: string;
      title: string;
      duration_minutes: number;
      total_questions: number;
      started_at: string;
      ends_at: string;
      questions: Question[];
      saved_answers: Array<{ question_id: string; selected_options: string[]; text_response?: string | null; is_marked_for_review: boolean }>;
    }>(`/testing/${assessmentId}/start`, {
      method: 'POST',
    });
  },

  saveAnswer: async (attemptId: string, answerData: any) => {
    return apiClient<any>(`/testing/attempts/${attemptId}/save-answer`, {
      method: 'POST',
      body: JSON.stringify(answerData),
    });
  },

  submitAssessment: async (attemptId: string) => {
    return apiClient<AssessmentResult>(`/testing/attempts/${attemptId}/submit`, {
      method: 'POST',
    });
  },

  getHistory: async () => {
    return apiClient<AssessmentAttempt[]>('/testing/history');
  },

  getResult: async (attemptId: string) => apiClient<AssessmentResult>(`/testing/attempts/${attemptId}/results`),
};

export const interviewsApi = {
  generateJd: async (payload: { job_role: string; target_company?: string; years_of_experience?: number; industry?: string }) =>
    apiClient<{ job_description: string; needed_skills: string[]; source: string }>('/interviews/generate-jd', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  initVoiceSession: async (interviewId: string, payload: { jd_data?: string; resume_data?: string; interview_time?: number }) =>
    apiClient<{
      voice_agent_enabled: boolean;
      base_url?: string;
      session_id?: string;
      session_token?: string;
      voice_name?: string;
      language?: string;
      ice_servers?: RTCIceServer[];
      reason?: string;
      message?: string;
    }>(`/interviews/${interviewId}/voice-session`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  bindVoiceInputHook: async (interviewId: string, payload: { webrtc_id: string; session_id?: string; voice_name?: string; language?: string }) =>
    apiClient<{ status: string; voice_agent_enabled?: boolean }>(`/interviews/${interviewId}/voice-input-hook`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  setup: async (config: any) => {
    return apiClient<MockInterviewSession>('/interviews/setup', {
      method: 'POST',
      body: JSON.stringify(config),
    });
  },

  respond: async (interviewId: string, candidate_answer: string, duration_seconds = 0) => {
    return apiClient<MockInterviewSession | InterviewReport>(`/interviews/${interviewId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ candidate_answer, duration_seconds }),
    });
  },

  conclude: async (interviewId: string) => {
    return apiClient<InterviewReport>(`/interviews/${interviewId}/conclude`, {
      method: 'POST',
    });
  },

  getReport: async (interviewId: string) => {
    return apiClient<InterviewReport>(`/interviews/${interviewId}/report`);
  },
};

export const dashboardApi = {
  getOverview: async () => {
    return apiClient<DashboardOverview>('/dashboard/overview');
  },

  getAnalytics: async () => {
    return apiClient<any>('/dashboard/analytics');
  },
};

export const adminApi = {
  getStats: async () => {
    return apiClient<any>('/admin/stats');
  },

  listUsers: async () => {
    return apiClient<any[]>('/admin/users');
  },
  setUserActive: async (id: string, isActive: boolean) => {
    return apiClient<any>(`/admin/users/${id}/active`, { method: 'PATCH', body: JSON.stringify({ is_active: isActive }) });
  },
};
