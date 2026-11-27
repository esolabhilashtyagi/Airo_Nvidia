import React, { useState, useEffect, useMemo } from 'react';
import {
  Code,
  LayoutTemplate,
  Plus,
  Trash2,
  User,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  GraduationCap,
  Award,
  FolderGit2,
  Wrench,
  Globe,
} from 'lucide-react';

export interface ResumeParsedDataShape {
  contact_info?: {
    full_name?: string;
    email?: string;
    phone?: string;
    location?: string;
    links?: string[];
  };
  skills?: string[];
  skill_categories?: Record<string, string[]>;
  education?: Array<{ raw_entry?: string; graduation_year?: number | null }>;
  experience?: Array<{ raw_entry?: string; responsibilities?: string[] }>;
  projects?: string[];
  certifications?: string[];
  awards?: string[];
  publications?: string[];
  languages?: string[];
  [key: string]: unknown;
}

interface ResumeParsedDataEditorProps {
  value: string;
  onChange?: (newJson: string) => void;
  readOnly?: boolean;
}

export const ResumeParsedDataEditor: React.FC<ResumeParsedDataEditorProps> = ({
  value,
  onChange,
  readOnly = false,
}) => {
  const [viewMode, setViewMode] = useState<'editor' | 'json'>('editor');
  const [newSkill, setNewSkill] = useState('');
  const [newAward, setNewAward] = useState('');
  const [newProject, setNewProject] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);

  const parsedData = useMemo<ResumeParsedDataShape>(() => {
    try {
      const parsed = JSON.parse(value);
      setParseError(null);
      return typeof parsed === 'object' && parsed !== null ? parsed : {};
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON');
      return {};
    }
  }, [value]);

  const updateField = (updater: (prev: ResumeParsedDataShape) => ResumeParsedDataShape) => {
    if (readOnly || !onChange) return;
    const updated = updater(parsedData);
    onChange(JSON.stringify(updated, null, 2));
  };

  const handleContactChange = (field: string, val: string) => {
    updateField((prev) => ({
      ...prev,
      contact_info: {
        ...(prev.contact_info ?? {}),
        [field]: val,
      },
    }));
  };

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

  const handleAddProject = () => {
    const trimmed = newProject.trim();
    if (!trimmed) return;
    updateField((prev) => ({
      ...prev,
      projects: [...(prev.projects ?? []), trimmed],
    }));
    setNewProject('');
  };

  const handleRemoveProject = (index: number) => {
    updateField((prev) => ({
      ...prev,
      projects: (prev.projects ?? []).filter((_, i) => i !== index),
    }));
  };

  const handleProjectEdit = (index: number, val: string) => {
    updateField((prev) => {
      const copy = [...(prev.projects ?? [])];
      copy[index] = val;
      return { ...prev, projects: copy };
    });
  };

  const handleAddExperience = () => {
    updateField((prev) => ({
      ...prev,
      experience: [
        ...(prev.experience ?? []),
        { raw_entry: 'Job Title · Company (Present)', responsibilities: [] },
      ],
    }));
  };

  const handleRemoveExperience = (index: number) => {
    updateField((prev) => ({
      ...prev,
      experience: (prev.experience ?? []).filter((_, i) => i !== index),
    }));
  };

  const handleExperienceEntryEdit = (index: number, val: string) => {
    updateField((prev) => {
      const copy = [...(prev.experience ?? [])];
      copy[index] = { ...copy[index], raw_entry: val };
      return { ...prev, experience: copy };
    });
  };

  const handleAddEducation = () => {
    updateField((prev) => ({
      ...prev,
      education: [
        ...(prev.education ?? []),
        { raw_entry: 'Degree in Field · University', graduation_year: new Date().getFullYear() },
      ],
    }));
  };

  const handleRemoveEducation = (index: number) => {
    updateField((prev) => ({
      ...prev,
      education: (prev.education ?? []).filter((_, i) => i !== index),
    }));
  };

  const handleEducationEdit = (index: number, field: 'raw_entry' | 'graduation_year', val: string | number) => {
    updateField((prev) => {
      const copy = [...(prev.education ?? [])];
      copy[index] = { ...copy[index], [field]: val };
      return { ...prev, education: copy };
    });
  };

  return (
    <div className="space-y-4">
      {/* Editor / JSON Mode Toggle */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('editor')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              viewMode === 'editor'
                ? 'bg-violet-700 text-white shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <LayoutTemplate className="h-3.5 w-3.5" />
            Structured Editor
          </button>
          <button
            type="button"
            onClick={() => setViewMode('json')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              viewMode === 'json'
                ? 'bg-violet-700 text-white shadow-2xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Code className="h-3.5 w-3.5" />
            Raw JSON
          </button>
        </div>
        <span className="text-[11px] text-slate-500 font-medium">
          {viewMode === 'editor' ? 'Form view for easy editing' : 'Developer code view'}
        </span>
      </div>

      {parseError && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Could not parse structured fields ({parseError}). Viewing in Raw JSON mode.
        </div>
      )}

      {/* Raw JSON View */}
      {(viewMode === 'json' || parseError) && (
        <div>
          <textarea
            aria-label="Editable extracted resume data in JSON"
            value={value}
            disabled={readOnly}
            onChange={(e) => onChange?.(e.target.value)}
            spellCheck={false}
            rows={16}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-5 text-slate-800 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:opacity-80"
          />
        </div>
      )}

      {/* Structured Visual Form Editor */}
      {viewMode === 'editor' && !parseError && (
        <div className="space-y-5">
          {/* 1. Contact Information Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200/80 pb-2">
              <User className="h-4 w-4 text-violet-700" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Contact & Personal Information
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Name</label>
                <div className="relative">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={parsedData.contact_info?.full_name ?? ''}
                    onChange={(e) => handleContactChange('full_name', e.target.value)}
                    placeholder="Candidate Name"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Email Address</label>
                <div className="relative">
                  <input
                    type="email"
                    disabled={readOnly}
                    value={parsedData.contact_info?.email ?? ''}
                    onChange={(e) => handleContactChange('email', e.target.value)}
                    placeholder="email@example.com"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Phone Number</label>
                <div className="relative">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={parsedData.contact_info?.phone ?? ''}
                    onChange={(e) => handleContactChange('phone', e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Location</label>
                <div className="relative">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={parsedData.contact_info?.location ?? ''}
                    onChange={(e) => handleContactChange('location', e.target.value)}
                    placeholder="City, Country"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Key Skills Section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-violet-700" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Extracted Skills ({parsedData.skills?.length ?? 0})
                </h3>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 min-h-12 items-center rounded-lg border border-slate-200 bg-white p-3">
              {(parsedData.skills ?? []).map((skill, index) => (
                <span
                  key={`${skill}-${index}`}
                  className="inline-flex items-center gap-1 rounded-full bg-violet-50 border border-violet-200/80 px-2.5 py-1 text-xs font-medium text-violet-800"
                >
                  {skill}
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label={`Remove skill ${skill}`}
                      onClick={() => handleRemoveSkill(index)}
                      className="ml-0.5 rounded-full p-0.5 hover:bg-violet-200 text-violet-600"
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
              <div className="flex items-center gap-2">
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
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
                <button
                  type="button"
                  onClick={handleAddSkill}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            )}
          </div>

          {/* 3. Awards & Achievements Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900"
                >
                  <Plus className="h-3.5 w-3.5" /> Add award
                </button>
              )}
            </div>
            <div className="space-y-2">
              {(parsedData.awards ?? []).map((award, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={award}
                    onChange={(e) => handleAwardEdit(index, e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
                  />
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label="Remove award"
                      onClick={() => handleRemoveAward(index)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {!parsedData.awards?.length && (
                <p className="text-xs text-slate-400 py-1">No awards extracted.</p>
              )}
            </div>
            {!readOnly && (
              <div className="flex items-center gap-2 pt-1">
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
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
                <button
                  type="button"
                  onClick={handleAddAward}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            )}
          </div>

          {/* 4. Work Experience Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900"
                >
                  <Plus className="h-3.5 w-3.5" /> Add experience
                </button>
              )}
            </div>
            <div className="space-y-3">
              {(parsedData.experience ?? []).map((exp, index) => (
                <div key={index} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      disabled={readOnly}
                      value={exp.raw_entry ?? ''}
                      onChange={(e) => handleExperienceEntryEdit(index, e.target.value)}
                      placeholder="Title · Company (Date Range)"
                      className="flex-1 font-semibold text-xs text-slate-900 border-b border-transparent focus:border-violet-500 focus:outline-none disabled:bg-transparent"
                    />
                    {!readOnly && (
                      <button
                        type="button"
                        aria-label="Remove experience entry"
                        onClick={() => handleRemoveExperience(index)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {exp.responsibilities && exp.responsibilities.length > 0 && (
                    <ul className="list-disc list-inside space-y-1 text-xs text-slate-600 pl-1">
                      {exp.responsibilities.map((resp, rIndex) => (
                        <li key={rIndex} className="leading-5">
                          {resp}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              {!parsedData.experience?.length && (
                <p className="text-xs text-slate-400 py-1">No experience entries recorded.</p>
              )}
            </div>
          </div>

          {/* 5. Education Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900"
                >
                  <Plus className="h-3.5 w-3.5" /> Add education
                </button>
              )}
            </div>
            <div className="space-y-2">
              {(parsedData.education ?? []).map((edu, index) => (
                <div key={index} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={edu.raw_entry ?? ''}
                    onChange={(e) => handleEducationEdit(index, 'raw_entry', e.target.value)}
                    placeholder="Degree · University"
                    className="flex-1 text-xs text-slate-900 border-none focus:outline-none disabled:bg-transparent"
                  />
                  <input
                    type="number"
                    disabled={readOnly}
                    value={edu.graduation_year ?? ''}
                    onChange={(e) => handleEducationEdit(index, 'graduation_year', Number(e.target.value) || 0)}
                    placeholder="Year"
                    className="w-20 rounded border border-slate-200 px-2 py-1 text-xs text-slate-800 focus:border-violet-500 focus:outline-none disabled:bg-transparent"
                  />
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label="Remove education entry"
                      onClick={() => handleRemoveEducation(index)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {!parsedData.education?.length && (
                <p className="text-xs text-slate-400 py-1">No education entries recorded.</p>
              )}
            </div>
          </div>

          {/* 6. Projects Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
              <div className="flex items-center gap-2">
                <FolderGit2 className="h-4 w-4 text-violet-700" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Projects ({parsedData.projects?.length ?? 0})
                </h3>
              </div>
            </div>
            <div className="space-y-2">
              {(parsedData.projects ?? []).map((proj, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    disabled={readOnly}
                    value={proj}
                    onChange={(e) => handleProjectEdit(index, e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:bg-slate-100"
                  />
                  {!readOnly && (
                    <button
                      type="button"
                      aria-label="Remove project"
                      onClick={() => handleRemoveProject(index)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {!parsedData.projects?.length && (
                <p className="text-xs text-slate-400 py-1">No projects extracted.</p>
              )}
            </div>
            {!readOnly && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newProject}
                  onChange={(e) => setNewProject(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddProject();
                    }
                  }}
                  placeholder="Enter project name or description..."
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
                />
                <button
                  type="button"
                  onClick={handleAddProject}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
