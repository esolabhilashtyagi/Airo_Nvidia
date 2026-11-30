import React, { useState, useMemo } from 'react';
import {
  Plus,
  Trash2,
  User,
  Briefcase,
  GraduationCap,
  Award,
  FolderGit2,
  Wrench,
  Globe,
  ExternalLink,
  ShieldCheck,
  Languages,
} from 'lucide-react';

export interface ResumeParsedDataShape {
  contact_info?: {
    full_name?: string;
    email?: string;
    phone?: string;
    location?: string | { city?: string; state?: string; country?: string; address?: string };
    links?: string[];
    [key: string]: unknown;
  };
  skills?: string[];
  skill_categories?: Record<string, string[]>;
  education?: Array<
    | {
        raw_entry?: string;
        degree?: string;
        degree_name?: string;
        field_of_study?: string;
        field?: string;
        institution?: string;
        university?: string;
        college?: string;
        school?: string;
        graduation_year?: number | string | null;
        year?: number | string | null;
        end_year?: number | string | null;
        dates?: string;
        [key: string]: unknown;
      }
    | string
  >;
  experience?: Array<
    | {
        raw_entry?: string;
        title?: string;
        job_title?: string;
        role?: string;
        position?: string;
        company?: string;
        company_name?: string;
        employer?: string;
        organization?: string;
        date_range?: string;
        dates?: string;
        duration?: string;
        period?: string;
        start_date?: string;
        end_date?: string;
        location?: string;
        responsibilities?: string[];
        highlights?: string[];
        description?: string[] | string;
        [key: string]: unknown;
      }
    | string
  >;
  projects?: Array<
    | {
        name?: string;
        title?: string;
        project_name?: string;
        description?: string;
        summary?: string;
        details?: string;
        highlights?: string[];
        responsibilities?: string[];
        technologies?: string[] | string;
        tech_stack?: string[] | string;
        skills?: string[] | string;
        url?: string;
        link?: string;
        [key: string]: unknown;
      }
    | string
  >;
  certifications?: Array<string | { name?: string; title?: string; issuer?: string; year?: string | number; [key: string]: unknown }>;
  awards?: Array<string | { title?: string; name?: string; organization?: string; year?: string | number; description?: string; [key: string]: unknown }>;
  publications?: Array<string | { title?: string; publisher?: string; year?: string | number; url?: string; [key: string]: unknown }>;
  languages?: Array<string | { language?: string; proficiency?: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

interface ResumeParsedDataEditorProps {
  value: string;
  onChange?: (newJson: string) => void;
  readOnly?: boolean;
}

// ==================== Normalization Helpers ====================

function getContactInfo(contact?: ResumeParsedDataShape['contact_info']) {
  if (!contact || typeof contact !== 'object') {
    return { full_name: '', email: '', phone: '', location: '', links: [] };
  }
  let locationStr = '';
  if (typeof contact.location === 'string') {
    locationStr = contact.location;
  } else if (typeof contact.location === 'object' && contact.location !== null) {
    const locObj = contact.location as Record<string, unknown>;
    locationStr = [locObj.city, locObj.state, locObj.country].filter(Boolean).join(', ') || String(locObj.address || '');
  } else {
    const city = (contact as Record<string, unknown>).city;
    const country = (contact as Record<string, unknown>).country;
    if (city || country) {
      locationStr = [city, country].filter(Boolean).join(', ');
    }
  }

  const links = Array.isArray(contact.links)
    ? contact.links.map(String).filter(Boolean)
    : [];

  return {
    full_name: String(contact.full_name || (contact as Record<string, unknown>).name || ''),
    email: String(contact.email || ''),
    phone: String(contact.phone || (contact as Record<string, unknown>).phone_number || ''),
    location: locationStr,
    links,
  };
}

function normalizeEducation(item: unknown): {
  degree: string;
  institution: string;
  graduation_year: string;
  raw_entry: string;
  original: Record<string, unknown>;
} {
  if (typeof item === 'string') {
    return {
      degree: item,
      institution: '',
      graduation_year: '',
      raw_entry: item,
      original: { raw_entry: item },
    };
  }
  const obj = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {};
  const degree = String(obj.degree || obj.degree_name || obj.qualification || obj.course || '').trim();
  const field = String(obj.field_of_study || obj.field || obj.major || obj.specialization || '').trim();
  const institution = String(obj.institution || obj.university || obj.college || obj.school || obj.institution_name || '').trim();
  const year = obj.graduation_year ?? obj.year ?? obj.end_year ?? obj.completion_year ?? obj.dates ?? '';
  let raw_entry = String(obj.raw_entry || '').trim();

  const fullDegree = degree && field && !degree.toLowerCase().includes(field.toLowerCase())
    ? `${degree} in ${field}`
    : (degree || field);

  if (!raw_entry) {
    const parts = [fullDegree, institution].filter(Boolean);
    raw_entry = parts.join(' · ');
  }

  return {
    degree: fullDegree || raw_entry,
    institution,
    graduation_year: year !== null && year !== undefined ? String(year) : '',
    raw_entry: raw_entry || fullDegree,
    original: obj,
  };
}

function normalizeExperience(item: unknown): {
  title: string;
  company: string;
  date_range: string;
  location: string;
  responsibilities: string[];
  raw_entry: string;
  original: Record<string, unknown>;
} {
  if (typeof item === 'string') {
    return {
      title: item,
      company: '',
      date_range: '',
      location: '',
      responsibilities: [],
      raw_entry: item,
      original: { raw_entry: item },
    };
  }
  const obj = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {};
  const title = String(obj.title || obj.job_title || obj.role || obj.position || '').trim();
  const company = String(obj.company || obj.company_name || obj.employer || obj.organization || '').trim();
  const dates = String(
    obj.date_range ||
    obj.dates ||
    obj.duration ||
    obj.period ||
    (obj.start_date ? `${obj.start_date} - ${obj.end_date || 'Present'}` : '') ||
    ''
  ).trim();
  const location = String(obj.location || obj.city || '').trim();
  let raw_entry = String(obj.raw_entry || '').trim();

  if (!raw_entry) {
    const titleCompany = [title, company].filter(Boolean).join(' · ');
    raw_entry = titleCompany + (dates ? ` (${dates})` : '');
  }

  let responsibilities: string[] = [];
  if (Array.isArray(obj.responsibilities)) {
    responsibilities = obj.responsibilities.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).filter(Boolean);
  } else if (Array.isArray(obj.highlights)) {
    responsibilities = obj.highlights.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).filter(Boolean);
  } else if (Array.isArray(obj.description)) {
    responsibilities = obj.description.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).filter(Boolean);
  } else if (typeof obj.description === 'string' && obj.description.trim()) {
    responsibilities = obj.description.split(/\n+|•/).map((s) => s.trim()).filter(Boolean);
  } else if (typeof obj.responsibilities === 'string' && (obj.responsibilities as string).trim()) {
    responsibilities = (obj.responsibilities as string).split(/\n+|•/).map((s) => s.trim()).filter(Boolean);
  }

  return {
    title: title || raw_entry,
    company,
    date_range: dates,
    location,
    responsibilities,
    raw_entry: raw_entry || title,
    original: obj,
  };
}

function normalizeProject(item: unknown): {
  name: string;
  description: string;
  technologies: string[];
  url: string;
  original: Record<string, unknown> | string;
} {
  if (typeof item === 'string') {
    return {
      name: item,
      description: '',
      technologies: [],
      url: '',
      original: item,
    };
  }
  const obj = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {};
  const name = String(obj.name || obj.title || obj.project_name || 'Project').trim();
  let description = String(obj.description || obj.summary || obj.details || '').trim();
  if (!description && Array.isArray(obj.highlights)) {
    description = obj.highlights.map(String).join('\n');
  } else if (!description && Array.isArray(obj.responsibilities)) {
    description = obj.responsibilities.map(String).join('\n');
  }

  let technologies: string[] = [];
  if (Array.isArray(obj.technologies)) {
    technologies = obj.technologies.map(String).filter(Boolean);
  } else if (typeof obj.technologies === 'string') {
    technologies = obj.technologies.split(/[,|•]/).map((s) => s.trim()).filter(Boolean);
  } else if (Array.isArray(obj.tech_stack)) {
    technologies = obj.tech_stack.map(String).filter(Boolean);
  } else if (typeof obj.tech_stack === 'string') {
    technologies = obj.tech_stack.split(/[,|•]/).map((s) => s.trim()).filter(Boolean);
  } else if (Array.isArray(obj.skills)) {
    technologies = obj.skills.map(String).filter(Boolean);
  }

  const url = String(obj.url || obj.link || obj.github_url || '').trim();

  return {
    name,
    description,
    technologies,
    url,
    original: obj,
  };
}

function normalizeAward(item: unknown): string {
  if (typeof item === 'string') return item;
  if (typeof item === 'object' && item !== null) {
    const obj = item as Record<string, unknown>;
    const title = String(obj.title || obj.name || obj.award || '').trim();
    const org = String(obj.organization || obj.issuer || obj.event || '').trim();
    const year = String(obj.year || obj.date || '').trim();
    const desc = String(obj.description || '').trim();
    const parts = [
      title,
      org ? `(${org})` : '',
      year ? `· ${year}` : '',
      desc ? `- ${desc}` : '',
    ].filter(Boolean);
    return parts.join(' ') || JSON.stringify(item);
  }
  return String(item ?? '');
}

function normalizeSimpleString(item: unknown): string {
  if (typeof item === 'string') return item;
  if (typeof item === 'object' && item !== null) {
    const obj = item as Record<string, unknown>;
    const title = String(obj.name || obj.title || obj.language || '').trim();
    const extra = String(obj.issuer || obj.proficiency || obj.publisher || obj.year || '').trim();
    return [title, extra].filter(Boolean).join(' · ') || JSON.stringify(item);
  }
  return String(item ?? '');
}

// ==================== Component Implementation ====================

export const ResumeParsedDataEditor: React.FC<ResumeParsedDataEditorProps> = ({
  value,
  onChange,
  readOnly = false,
}) => {
  const [newSkill, setNewSkill] = useState('');
  const [newAward, setNewAward] = useState('');
  const [newProjectName, setNewProjectName] = useState('');
  const [newCertification, setNewCertification] = useState('');
  const [newLanguage, setNewLanguage] = useState('');
  const [newLink, setNewLink] = useState('');
  const [newRespTexts, setNewRespTexts] = useState<Record<number, string>>({});

  const { parsedData, parseError } = useMemo<{ parsedData: ResumeParsedDataShape; parseError: string | null }>(() => {
    try {
      const parsed = JSON.parse(value);
      return {
        parsedData: typeof parsed === 'object' && parsed !== null ? parsed : {},
        parseError: null,
      };
    } catch (err) {
      return {
        parsedData: {},
        parseError: err instanceof Error ? err.message : 'Invalid JSON',
      };
    }
  }, [value]);

  const updateField = (updater: (prev: ResumeParsedDataShape) => ResumeParsedDataShape) => {
    if (readOnly || !onChange) return;
    const updated = updater(parsedData);
    onChange(JSON.stringify(updated, null, 2));
  };

  // ----- Contact Handlers -----
  const handleContactChange = (field: string, val: string) => {
    updateField((prev) => ({
      ...prev,
      contact_info: {
        ...(prev.contact_info ?? {}),
        [field]: val,
      },
    }));
  };

  const handleAddLink = () => {
    const trimmed = newLink.trim();
    if (!trimmed) return;
    updateField((prev) => {
      const current = prev.contact_info?.links ?? [];
      if (current.includes(trimmed)) return prev;
      return {
        ...prev,
        contact_info: {
          ...(prev.contact_info ?? {}),
          links: [...current, trimmed],
        },
      };
    });
    setNewLink('');
  };

  const handleRemoveLink = (index: number) => {
    updateField((prev) => ({
      ...prev,
      contact_info: {
        ...(prev.contact_info ?? {}),
        links: (prev.contact_info?.links ?? []).filter((_, i) => i !== index),
      },
    }));
  };

  // ----- Skills Handlers -----
  const handleAddSkill = () => {
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    updateField((prev) => {
      const current = prev.skills ?? [];
      if (current.includes(trimmed)) return prev;
      return {
        ...prev,
        skills: [...current, trimmed],
      };
    });
    setNewSkill('');
  };

  const handleRemoveSkill = (indexToRemove: number) => {
    updateField((prev) => ({
      ...prev,
      skills: (prev.skills ?? []).filter((_, i) => i !== indexToRemove),
    }));
  };

  // ----- Experience Handlers -----
  const handleAddExperience = () => {
    updateField((prev) => ({
      ...prev,
      experience: [
        ...(prev.experience ?? []),
        {
          title: 'Job Title',
          company: 'Company Name',
          date_range: 'Date Range',
          responsibilities: [],
          raw_entry: 'Job Title · Company Name (Date Range)',
        },
      ],
    }));
  };

  const handleRemoveExperience = (index: number) => {
    updateField((prev) => ({
      ...prev,
      experience: (prev.experience ?? []).filter((_, i) => i !== index),
    }));
  };

  const handleExperienceChange = (
    index: number,
    patch: { title?: string; company?: string; date_range?: string; location?: string }
  ) => {
    updateField((prev) => {
      const list = [...(prev.experience ?? [])];
      const current = normalizeExperience(list[index]);
      const nextTitle = patch.title !== undefined ? patch.title : current.title;
      const nextCompany = patch.company !== undefined ? patch.company : current.company;
      const nextDates = patch.date_range !== undefined ? patch.date_range : current.date_range;
      const nextLoc = patch.location !== undefined ? patch.location : current.location;
      const combined = [nextTitle, nextCompany].filter(Boolean).join(' · ') + (nextDates ? ` (${nextDates})` : '');

      list[index] = {
        ...current.original,
        title: nextTitle,
        company: nextCompany,
        date_range: nextDates,
        location: nextLoc,
        responsibilities: current.responsibilities,
        raw_entry: combined,
      };
      return { ...prev, experience: list };
    });
  };

  const handleAddResponsibility = (expIndex: number) => {
    const text = (newRespTexts[expIndex] || '').trim();
    if (!text) return;
    updateField((prev) => {
      const list = [...(prev.experience ?? [])];
      const current = normalizeExperience(list[expIndex]);
      list[expIndex] = {
        ...current.original,
        responsibilities: [...current.responsibilities, text],
      };
      return { ...prev, experience: list };
    });
    setNewRespTexts((prev) => ({ ...prev, [expIndex]: '' }));
  };

  const handleEditResponsibility = (expIndex: number, respIndex: number, val: string) => {
    updateField((prev) => {
      const list = [...(prev.experience ?? [])];
      const current = normalizeExperience(list[expIndex]);
      const updatedResps = [...current.responsibilities];
      updatedResps[respIndex] = val;
      list[expIndex] = {
        ...current.original,
        responsibilities: updatedResps,
      };
      return { ...prev, experience: list };
    });
  };

  const handleRemoveResponsibility = (expIndex: number, respIndex: number) => {
    updateField((prev) => {
      const list = [...(prev.experience ?? [])];
      const current = normalizeExperience(list[expIndex]);
      list[expIndex] = {
        ...current.original,
        responsibilities: current.responsibilities.filter((_, i) => i !== respIndex),
      };
      return { ...prev, experience: list };
    });
  };

  // ----- Education Handlers -----
  const handleAddEducation = () => {
    updateField((prev) => ({
      ...prev,
      education: [
        ...(prev.education ?? []),
        {
          degree: 'Degree & Specialization',
          institution: 'University / College',
          graduation_year: new Date().getFullYear(),
          raw_entry: 'Degree & Specialization · University / College',
        },
      ],
    }));
  };

  const handleRemoveEducation = (index: number) => {
    updateField((prev) => ({
      ...prev,
      education: (prev.education ?? []).filter((_, i) => i !== index),
    }));
  };

  const handleEducationChange = (
    index: number,
    patch: { degree?: string; institution?: string; graduation_year?: string }
  ) => {
    updateField((prev) => {
      const list = [...(prev.education ?? [])];
      const current = normalizeEducation(list[index]);
      const nextDegree = patch.degree !== undefined ? patch.degree : current.degree;
      const nextInst = patch.institution !== undefined ? patch.institution : current.institution;
      const nextYear = patch.graduation_year !== undefined ? patch.graduation_year : current.graduation_year;
      const yearNum = nextYear ? parseInt(String(nextYear), 10) || nextYear : null;
      const combined = [nextDegree, nextInst].filter(Boolean).join(' · ');

      list[index] = {
        ...current.original,
        degree: nextDegree,
        institution: nextInst,
        graduation_year: yearNum,
        raw_entry: combined,
      };
      return { ...prev, education: list };
    });
  };

  // ----- Projects Handlers -----
  const handleAddProject = () => {
    const trimmed = newProjectName.trim();
    if (!trimmed) return;
    updateField((prev) => ({
      ...prev,
      projects: [
        ...(prev.projects ?? []),
        {
          name: trimmed,
          title: trimmed,
          description: '',
          technologies: [],
          url: '',
        },
      ],
    }));
    setNewProjectName('');
  };

  const handleRemoveProject = (index: number) => {
    updateField((prev) => ({
      ...prev,
      projects: (prev.projects ?? []).filter((_, i) => i !== index),
    }));
  };

  const handleProjectChange = (
    index: number,
    patch: { name?: string; description?: string; technologies?: string[]; url?: string }
  ) => {
    updateField((prev) => {
      const list = [...(prev.projects ?? [])];
      const current = normalizeProject(list[index]);
      const nextName = patch.name !== undefined ? patch.name : current.name;
      const nextDesc = patch.description !== undefined ? patch.description : current.description;
      const nextTech = patch.technologies !== undefined ? patch.technologies : current.technologies;
      const nextUrl = patch.url !== undefined ? patch.url : current.url;

      if (typeof current.original === 'object' && current.original !== null) {
        list[index] = {
          ...current.original,
          name: nextName,
          title: nextName,
          description: nextDesc,
          technologies: nextTech,
          tech_stack: nextTech,
          url: nextUrl,
        };
      } else {
        list[index] = {
          name: nextName,
          title: nextName,
          description: nextDesc,
          technologies: nextTech,
          url: nextUrl,
        };
      }
      return { ...prev, projects: list };
    });
  };

  // ----- Awards Handlers -----
  const handleAddAward = () => {
    const trimmed = newAward.trim();
    if (!trimmed) return;
    updateField((prev) => ({
      ...prev,
      awards: [...(prev.awards ?? []), trimmed],
    }));
    setNewAward('');
  };

  const handleRemoveAward = (index: number) => {
    updateField((prev) => ({
      ...prev,
      awards: (prev.awards ?? []).filter((_, i) => i !== index),
    }));
  };

  const handleAwardEdit = (index: number, val: string) => {
    updateField((prev) => {
      const copy = [...(prev.awards ?? [])];
      copy[index] = val;
      return { ...prev, awards: copy };
    });
  };

  // ----- Certifications Handlers -----
  const handleAddCertification = () => {
    const trimmed = newCertification.trim();
    if (!trimmed) return;
    updateField((prev) => ({
      ...prev,
      certifications: [...(prev.certifications ?? []), trimmed],
    }));
    setNewCertification('');
  };

  const handleRemoveCertification = (index: number) => {
    updateField((prev) => ({
      ...prev,
      certifications: (prev.certifications ?? []).filter((_, i) => i !== index),
    }));
  };

  const handleCertificationEdit = (index: number, val: string) => {
    updateField((prev) => {
      const copy = [...(prev.certifications ?? [])];
      copy[index] = val;
      return { ...prev, certifications: copy };
    });
  };

  // ----- Languages Handlers -----
  const handleAddLanguage = () => {
    const trimmed = newLanguage.trim();
    if (!trimmed) return;
    updateField((prev) => ({
      ...prev,
      languages: [...(prev.languages ?? []), trimmed],
    }));
    setNewLanguage('');
  };

  const handleRemoveLanguage = (index: number) => {
    updateField((prev) => ({
      ...prev,
      languages: (prev.languages ?? []).filter((_, i) => i !== index),
    }));
  };

  const contact = getContactInfo(parsedData.contact_info);

  if (parseError) {
    return (
      <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
        <p className="font-semibold">Unable to display structured editor</p>
        <p className="mt-1">The resume data contains invalid formatting: {parseError}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Contact & Personal Information Card */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2.5">
          <User className="h-4 w-4 text-violet-700" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Contact & Personal Information
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Name</label>
            <input
              type="text"
              disabled={readOnly}
              value={contact.full_name}
              onChange={(e) => handleContactChange('full_name', e.target.value)}
              placeholder="Candidate Name"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Email Address</label>
            <input
              type="email"
              disabled={readOnly}
              value={contact.email}
              onChange={(e) => handleContactChange('email', e.target.value)}
              placeholder="email@example.com"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Phone Number</label>
            <input
              type="text"
              disabled={readOnly}
              value={contact.phone}
              onChange={(e) => handleContactChange('phone', e.target.value)}
              placeholder="+91 9876543210"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Location</label>
            <input
              type="text"
              disabled={readOnly}
              value={contact.location}
              onChange={(e) => handleContactChange('location', e.target.value)}
              placeholder="City, Country"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
            />
          </div>
        </div>

        {/* Professional Links */}
        <div className="pt-1 border-t border-slate-200/60">
          <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
            Professional Links & Profiles
          </label>
          <div className="flex flex-wrap gap-1.5 items-center">
            {contact.links.map((link, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs text-violet-900"
              >
                <Globe className="h-3 w-3 text-violet-600" />
                <a
                  href={link.startsWith('http') ? link : `https://${link}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline max-w-[200px] truncate"
                >
                  {link}
                </a>
                {!readOnly && (
                  <button
                    type="button"
                    aria-label={`Remove link ${link}`}
                    onClick={() => handleRemoveLink(idx)}
                    className="rounded p-0.5 hover:bg-violet-200 text-violet-700"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
            {!contact.links.length && (
              <span className="text-xs text-slate-400">No profile links detected.</span>
            )}
          </div>
          {!readOnly && (
            <div className="mt-2 flex items-center gap-2 max-w-md">
              <input
                type="text"
                value={newLink}
                onChange={(e) => setNewLink(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddLink();
                  }
                }}
                placeholder="Add profile link (e.g. linkedin.com/in/username)..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-violet-800"
              >
                <Plus className="h-3.5 w-3.5" /> Add link
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Key Skills Section */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-violet-700" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Extracted Skills ({parsedData.skills?.length ?? 0})
            </h3>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 min-h-12 items-center rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          {(parsedData.skills ?? []).map((skill, index) => (
            <span
              key={`${skill}-${index}`}
              className="inline-flex items-center gap-1 rounded-full bg-violet-50 border border-violet-200/80 px-2.5 py-1 text-xs font-medium text-violet-800 shadow-2xs"
            >
              {skill}
              {!readOnly && (
                <button
                  type="button"
                  aria-label={`Remove skill ${skill}`}
                  onClick={() => handleRemoveSkill(index)}
                  className="ml-0.5 rounded-full p-0.5 hover:bg-violet-200 text-violet-600 cursor-pointer"
                >
                  ×
                </button>
              )}
            </span>
          ))}
          {!parsedData.skills?.length && (
            <span className="text-xs text-slate-400">No skills extracted. Add skills below.</span>
          )}
        </div>
        {!readOnly && (
          <div className="flex items-center gap-2 max-w-md">
            <input
              type="text"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSkill();
                }
              }}
              placeholder="Add a new skill (e.g. Python, React, PyTorch)..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
            />
            <button
              type="button"
              onClick={handleAddSkill}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-violet-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
        )}
      </section>

      {/* 3. Work Experience Section */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-violet-700" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Work Experience ({parsedData.experience?.length ?? 0})
            </h3>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={handleAddExperience}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add experience
            </button>
          )}
        </div>

        <div className="space-y-4">
          {(parsedData.experience ?? []).map((expItem, index) => {
            const exp = normalizeExperience(expItem);
            return (
              <div key={index} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Role / Title
                      </label>
                      <input
                        type="text"
                        disabled={readOnly}
                        value={exp.title}
                        onChange={(e) => handleExperienceChange(index, { title: e.target.value })}
                        placeholder="e.g. Senior Frontend Engineer"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Company / Employer
                      </label>
                      <input
                        type="text"
                        disabled={readOnly}
                        value={exp.company}
                        onChange={(e) => handleExperienceChange(index, { company: e.target.value })}
                        placeholder="e.g. Acme Corp"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Date Range
                      </label>
                      <input
                        type="text"
                        disabled={readOnly}
                        value={exp.date_range}
                        onChange={(e) => handleExperienceChange(index, { date_range: e.target.value })}
                        placeholder="e.g. 2022 - Present"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs text-slate-800 focus:border-violet-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label="Remove experience entry"
                      onClick={() => handleRemoveExperience(index)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors shrink-0 mt-5 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Responsibilities list */}
                <div className="border-t border-slate-100 pt-3">
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    Key Responsibilities & Achievements ({exp.responsibilities.length})
                  </label>
                  <div className="space-y-2">
                    {exp.responsibilities.map((resp, rIndex) => (
                      <div key={rIndex} className="flex items-start gap-2">
                        <span className="text-violet-600 text-sm mt-1 shrink-0">•</span>
                        <input
                          type="text"
                          disabled={readOnly}
                          value={resp}
                          onChange={(e) => handleEditResponsibility(index, rIndex, e.target.value)}
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 leading-relaxed focus:border-violet-500 focus:outline-none disabled:bg-slate-50"
                        />
                        {!readOnly && (
                          <button
                            type="button"
                            aria-label="Remove responsibility"
                            onClick={() => handleRemoveResponsibility(index, rIndex)}
                            className="p-1 text-slate-300 hover:text-rose-600 rounded shrink-0 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    {!exp.responsibilities.length && (
                      <p className="text-xs text-slate-400 italic">No responsibility bullet points recorded.</p>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <input
                        type="text"
                        value={newRespTexts[index] || ''}
                        onChange={(e) => setNewRespTexts({ ...newRespTexts, [index]: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddResponsibility(index);
                          }
                        }}
                        placeholder="Add new responsibility or achievement bullet..."
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddResponsibility(index)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" /> Add bullet
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {!parsedData.experience?.length && (
            <p className="text-xs text-slate-400 py-1">No experience entries recorded.</p>
          )}
        </div>
      </section>

      {/* 4. Education Section */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-violet-700" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Education ({parsedData.education?.length ?? 0})
            </h3>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={handleAddEducation}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add education
            </button>
          )}
        </div>

        <div className="space-y-3">
          {(parsedData.education ?? []).map((eduItem, index) => {
            const edu = normalizeEducation(eduItem);
            return (
              <div key={index} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Degree & Field
                      </label>
                      <input
                        type="text"
                        disabled={readOnly}
                        value={edu.degree}
                        onChange={(e) => handleEducationChange(index, { degree: e.target.value })}
                        placeholder="e.g. B.Tech Computer Science"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        University / Institution
                      </label>
                      <input
                        type="text"
                        disabled={readOnly}
                        value={edu.institution}
                        onChange={(e) => handleEducationChange(index, { institution: e.target.value })}
                        placeholder="e.g. Stanford University"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Graduation Year / Dates
                      </label>
                      <input
                        type="text"
                        disabled={readOnly}
                        value={edu.graduation_year}
                        onChange={(e) => handleEducationChange(index, { graduation_year: e.target.value })}
                        placeholder="e.g. 2024"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs text-slate-800 focus:border-violet-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label="Remove education entry"
                      onClick={() => handleRemoveEducation(index)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors shrink-0 mt-5 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {!parsedData.education?.length && (
            <p className="text-xs text-slate-400 py-1">No education entries recorded.</p>
          )}
        </div>
      </section>

      {/* 5. Projects Section (Clean Object / String Mapper - Zero [object Object]) */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
          <div className="flex items-center gap-2">
            <FolderGit2 className="h-4 w-4 text-violet-700" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Projects ({parsedData.projects?.length ?? 0})
            </h3>
          </div>
        </div>

        <div className="space-y-3">
          {(parsedData.projects ?? []).map((projItem, index) => {
            const proj = normalizeProject(projItem);
            return (
              <div key={index} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Project Name / Title
                      </label>
                      <input
                        type="text"
                        disabled={readOnly}
                        value={proj.name}
                        onChange={(e) => handleProjectChange(index, { name: e.target.value })}
                        placeholder="Project Name"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-violet-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Project URL / Repository
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          disabled={readOnly}
                          value={proj.url}
                          onChange={(e) => handleProjectChange(index, { url: e.target.value })}
                          placeholder="e.g. github.com/username/project"
                          className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs text-slate-800 focus:border-violet-500 focus:bg-white focus:outline-none"
                        />
                        {proj.url && (
                          <a
                            href={proj.url.startsWith('http') ? proj.url : `https://${proj.url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-violet-700 hover:text-violet-900 rounded shrink-0"
                            title="Open project URL"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label="Remove project"
                      onClick={() => handleRemoveProject(index)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors shrink-0 mt-5 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Tech Stack Chips */}
                {proj.technologies.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mr-1">Tech:</span>
                    {proj.technologies.map((tech, tIdx) => (
                      <span
                        key={tIdx}
                        className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}

                {/* Description Textarea */}
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Project Description & Highlights
                  </label>
                  <textarea
                    rows={2}
                    disabled={readOnly}
                    value={proj.description}
                    onChange={(e) => handleProjectChange(index, { description: e.target.value })}
                    placeholder="Describe what this project does, key technical architecture, and impact..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 text-xs leading-relaxed text-slate-800 focus:border-violet-500 focus:bg-white focus:outline-none disabled:bg-slate-50"
                  />
                </div>
              </div>
            );
          })}
          {!parsedData.projects?.length && (
            <p className="text-xs text-slate-400 py-1">No projects extracted.</p>
          )}
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2 pt-1 max-w-md">
            <input
              type="text"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddProject();
                }
              }}
              placeholder="Enter new project title..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
            />
            <button
              type="button"
              onClick={handleAddProject}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-violet-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Project
            </button>
          </div>
        )}
      </section>

      {/* 6. Awards & Honors Section */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-violet-700" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Awards & Honors ({parsedData.awards?.length ?? 0})
            </h3>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={handleAddAward}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add award
            </button>
          )}
        </div>
        <div className="space-y-2">
          {(parsedData.awards ?? []).map((awardItem, index) => {
            const award = normalizeAward(awardItem);
            return (
              <div key={index} className="flex items-center gap-2">
                <input
                  type="text"
                  disabled={readOnly}
                  value={award}
                  onChange={(e) => handleAwardEdit(index, e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 shadow-2xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
                />
                {!readOnly && (
                  <button
                    type="button"
                    aria-label="Remove award"
                    onClick={() => handleRemoveAward(index)}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
          {!parsedData.awards?.length && (
            <p className="text-xs text-slate-400 py-1">No awards extracted.</p>
          )}
        </div>
        {!readOnly && (
          <div className="flex items-center gap-2 pt-1 max-w-md">
            <input
              type="text"
              value={newAward}
              onChange={(e) => setNewAward(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddAward();
                }
              }}
              placeholder="Enter award (e.g. Hackathon Winner, Top Performer)..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
            />
            <button
              type="button"
              onClick={handleAddAward}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-violet-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
        )}
      </section>

      {/* 7. Certifications Section (if available or candidate wants to add) */}
      {(parsedData.certifications?.length || !readOnly) && (
        <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-violet-700" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Certifications & Credentials ({parsedData.certifications?.length ?? 0})
              </h3>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={handleAddCertification}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add credential
              </button>
            )}
          </div>
          <div className="space-y-2">
            {(parsedData.certifications ?? []).map((certItem, index) => {
              const cert = normalizeSimpleString(certItem);
              return (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={cert}
                    onChange={(e) => handleCertificationEdit(index, e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 shadow-2xs focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
                  />
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label="Remove certification"
                      onClick={() => handleRemoveCertification(index)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            {!parsedData.certifications?.length && (
              <p className="text-xs text-slate-400 py-1">No certifications listed.</p>
            )}
          </div>
          {!readOnly && (
            <div className="flex items-center gap-2 pt-1 max-w-md">
              <input
                type="text"
                value={newCertification}
                onChange={(e) => setNewCertification(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCertification();
                  }
                }}
                placeholder="Enter credential (e.g. AWS Certified Solutions Architect)..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
              />
              <button
                type="button"
                onClick={handleAddCertification}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-violet-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          )}
        </section>
      )}

      {/* 8. Languages Section (if available or candidate wants to add) */}
      {(parsedData.languages?.length || !readOnly) && (
        <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
            <div className="flex items-center gap-2">
              <Languages className="h-4 w-4 text-violet-700" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Languages ({parsedData.languages?.length ?? 0})
              </h3>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            {(parsedData.languages ?? []).map((langItem, index) => {
              const lang = normalizeSimpleString(langItem);
              return (
                <span
                  key={index}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 shadow-2xs"
                >
                  <span>{lang}</span>
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label={`Remove language ${lang}`}
                      onClick={() => handleRemoveLanguage(index)}
                      className="text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </span>
              );
            })}
            {!parsedData.languages?.length && (
              <span className="text-xs text-slate-400">No languages listed.</span>
            )}
          </div>
          {!readOnly && (
            <div className="flex items-center gap-2 pt-1 max-w-xs">
              <input
                type="text"
                value={newLanguage}
                onChange={(e) => setNewLanguage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddLanguage();
                  }
                }}
                placeholder="Language (e.g. English, Hindi)..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 shadow-2xs outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
              />
              <button
                type="button"
                onClick={handleAddLanguage}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-violet-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
