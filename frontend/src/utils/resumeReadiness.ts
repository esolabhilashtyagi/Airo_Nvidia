import type { ResumeParsedData } from '../types';

export interface ReadinessCheck {
  label: string;
  score: number;
  maxScore: number;
  evidence: string;
  explanation?: string;
}

export interface ResumeReadiness {
  score: number;
  checks: ReadinessCheck[];
  improvements: string[];
}

const SECTION_PATTERNS: Record<string, RegExp> = {
  Summary: /^(professional\s+)?(summary|profile|objective|about me)$/i,
  Experience: /^(professional\s+)?(work\s+)?(experience|employment|work history|professional history)$/i,
  Education: /^(education|academic background|qualifications)$/i,
  Skills: /^(technical\s+)?(skills|technologies|technical stack|competencies)$/i,
  Projects: /^(selected\s+)?(projects|selected work|portfolio)$/i,
};

const QUANTIFIED_OUTCOME = /(?<!\d)(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(?:\+)?\s*(?:%|(?:x|k|m|ms|seconds?|minutes?|hours?|days?|users?|clients?|requests?|projects?|people)(?![a-z]))/i;

function countQuantifiedOutcomeLines(lines: string[]): number {
  let section: 'experience' | 'projects' | null = null;
  let count = 0;
  for (const line of lines) {
    const heading = line.replace(/^[\W_]+|[\W_]+$/g, '');
    if (/^(professional\s+)?(work\s+)?(experience|employment|work history|professional history)$/i.test(heading)) {
      section = 'experience';
      continue;
    }
    if (/^(selected\s+)?(projects|selected work|portfolio)$/i.test(heading)) {
      section = 'projects';
      continue;
    }
    if (/^(professional\s+)?(summary|profile|objective|about me|education|academic background|qualifications|skills|technical skills|technologies|technical stack|competencies)$/i.test(heading)) {
      section = null;
      continue;
    }
    if (section && QUANTIFIED_OUTCOME.test(line)) count += 1;
  }
  return count;
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * A transparent, deterministic readiness heuristic over the candidate's extracted
 * resume. It is not a score from an employer's ATS and does not predict hiring.
 */
export function calculateResumeReadiness(rawText: string, parsed: ResumeParsedData): ResumeReadiness | null {
  const text = rawText.trim();
  if (!text) return null;

  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const contact = parsed.contact_info ?? {};
  const email = Object.entries(contact).some(([key, value]) => /email/i.test(key) && Boolean(clean(value)))
    || /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text);
  const phone = Object.entries(contact).some(([key, value]) => /phone|mobile|telephone/i.test(key) && Boolean(clean(value)))
    || /(?:\+?\d[\d ().-]{7,}\d)/.test(text);

  const sectionNames = Object.keys(SECTION_PATTERNS).filter((name) => {
    const hasHeading = lines.some((line) => SECTION_PATTERNS[name].test(line.replace(/^[\W_]+|[\W_]+$/g, '')));
    const data = parsed as unknown as Record<string, unknown>;
    const hasExtractedData = name === 'Summary' ? Boolean(clean(data.professional_summary) || clean(data.summary))
      : name === 'Experience' ? Array.isArray(parsed.experience) && parsed.experience.length > 0
        : name === 'Education' ? Array.isArray(parsed.education) && parsed.education.length > 0
          : name === 'Skills' ? Array.isArray(parsed.skills) && parsed.skills.length > 0
            : Array.isArray(parsed.projects) && parsed.projects.length > 0;
    return hasHeading || hasExtractedData;
  });
  const skillCount = Array.isArray(parsed.skills) ? parsed.skills.filter((skill) => clean(skill)).length : 0;
  const measurableLines = countQuantifiedOutcomeLines(lines);
  const wordCount = text.match(/[\p{L}\p{N}][\p{L}\p{N}+#./-]*/gu)?.length ?? 0;
  const duplicateLines = new Set(lines.map((line) => line.replace(/\s+/g, ' ').toLowerCase())).size < lines.length;
  const hasCorruption = text.includes('\uFFFD');
  const hasOverlongLine = lines.some((line) => line.length > 240);

  const missingSections = Object.keys(SECTION_PATTERNS).filter((name) => !sectionNames.includes(name));
  const contactScore = Number(email) * 8 + Number(phone) * 7;
  const sectionScore = sectionNames.length * 6;
  const skillScore = skillCount >= 5 ? 15 : skillCount > 0 ? Math.round(skillCount / 5 * 15) : 0;
  const measurableScore = Math.min(measurableLines, 3) * 5;
  const wordScore = wordCount >= 200 ? 10 : wordCount >= 80 ? 7 : wordCount >= 30 ? 4 : 1;
  const readabilityScore = wordScore + (lines.length >= 5 ? 5 : 2) + (hasCorruption ? 0 : 5) + (duplicateLines || hasOverlongLine ? 0 : 5);

  const readabilityDeductions: string[] = [];
  if (wordCount < 200) readabilityDeductions.push(`under 200 words (-${10 - wordScore} pts)`);
  if (lines.length < 5) readabilityDeductions.push('fewer than 5 lines (-3 pts)');
  if (hasCorruption) readabilityDeductions.push('corrupted glyphs (-5 pts)');
  if (duplicateLines) readabilityDeductions.push('duplicate lines (-5 pts)');
  if (hasOverlongLine) readabilityDeductions.push('overlong line >240 chars (-5 pts)');

  const checks: ReadinessCheck[] = [
    {
      label: 'Contact details',
      score: contactScore,
      maxScore: 15,
      evidence: `${email ? 'Email found' : 'Email not detected'} · ${phone ? 'Phone found' : 'Phone not detected'}`,
      explanation: email && phone
        ? 'Full marks (15/15 pts): reachable email and phone number detected.'
        : `Missing ${!email && !phone ? 'email & phone' : !email ? 'email (-8 pts)' : 'phone (-7 pts)'} — add contact info at the top.`,
    },
    {
      label: 'Standard resume sections',
      score: sectionScore,
      maxScore: 30,
      evidence: `${sectionNames.length}/5 detected${sectionNames.length ? `: ${sectionNames.join(', ')}` : ''}`,
      explanation: missingSections.length === 0
        ? 'Full marks (30/30 pts): all 5 standard sections are clearly labeled.'
        : `Missing ${missingSections.join(', ')} (-${30 - sectionScore} pts) — add clear section headings.`,
    },
    {
      label: 'Skills section content',
      score: skillScore,
      maxScore: 15,
      evidence: `${skillCount} extracted skill${skillCount === 1 ? '' : 's'}`,
      explanation: skillCount >= 5
        ? `Full marks (15/15 pts): ${skillCount} skills meet the 5+ benchmark.`
        : `${skillCount}/5 skills detected (-${15 - skillScore} pts) — list at least 5 core tools or skills.`,
    },
    {
      label: 'Measurable experience or project bullets',
      score: measurableScore,
      maxScore: 15,
      evidence: `${measurableLines} line${measurableLines === 1 ? '' : 's'} with numeric evidence detected`,
      explanation: measurableLines >= 3
        ? 'Full marks (15/15 pts): 3+ quantified impact bullets found.'
        : `${measurableLines}/3 quantified bullets (-${15 - measurableScore} pts) — add real metrics (%, time, scale).`,
    },
    {
      label: 'Text readability and extraction',
      score: readabilityScore,
      maxScore: 25,
      evidence: `${wordCount} words · ${lines.length} non-empty lines${hasCorruption ? ' · replacement characters found' : ''}${duplicateLines ? ' · duplicate lines found' : ''}${hasOverlongLine ? ' · unusually long line found' : ''}`,
      explanation: readabilityDeductions.length === 0
        ? 'Full marks (25/25 pts): clean extraction, adequate length, and no duplicate lines.'
        : `Deducted for ${readabilityDeductions.join(', ')}.`,
    },
  ];

  const improvements: string[] = [];
  if (!email || !phone) improvements.push(`Make sure your resume text includes a reachable ${!email && !phone ? 'email address and phone number' : !email ? 'email address' : 'phone number'}.`);
  if (missingSections.length) improvements.push(`Add clear headings for relevant sections that are missing: ${missingSections.join(', ')}.`);
  if (skillCount < 5) improvements.push('List your relevant tools and skills in a clearly labeled skills section; include only skills you can support with experience.');
  if (measurableLines < 3) improvements.push('Where accurate, strengthen experience or project bullets with scope and outcomes (for example, users served, time saved, or percentage change). Do not invent metrics.');
  if (hasCorruption || duplicateLines || hasOverlongLine || wordCount < 80 || lines.length < 5) improvements.push('Check the extracted-text preview against the original file; use clear section breaks, remove duplicated text, and keep bullets readable.');

  return { score: checks.reduce((total, check) => total + check.score, 0), checks, improvements };
}
