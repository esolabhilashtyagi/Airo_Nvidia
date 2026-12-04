const ROLE_ALIASES: Array<{ patterns: RegExp[]; canonical: string }> = [
  {
    patterns: [
      /^sde(\s*[-_]?\s*(i|ii|iii|1|2|3|4|intern|junior|senior|staff))?$/i,
      /^swe(\s*[-_]?\s*(i|ii|iii|1|2|3|intern|junior|senior))?$/i,
      /^(sw|soft|softw|softwar|sofware|softwre|softwear)\s*(eng|enginer|enegineer|engneer|engineer|dev|devloper|developer)$/i,
      /^software\s*(eng|enegineer|enginer|engneer|devloper|develper)$/i,
    ],
    canonical: 'Software Engineer',
  },
  {
    patterns: [
      /^(fe|front\s*-?\s*end)(\s*(dev|devloper|developer|eng|engineer|enegineer))?$/i,
      /^react\s*(dev|developer|eng|engineer)?$/i,
    ],
    canonical: 'Frontend Engineer',
  },
  {
    patterns: [
      /^(be|back\s*-?\s*end)(\s*(dev|devloper|developer|eng|engineer|enegineer))?$/i,
    ],
    canonical: 'Backend Engineer',
  },
  {
    patterns: [
      /^(fs|fse|full\s*-?\s*stack)(\s*(dev|devloper|developer|eng|engineer|enegineer))?$/i,
    ],
    canonical: 'Full Stack Engineer',
  },
  {
    patterns: [
      /^(mle|ml\s*eng|ai\/?ml|ai\s*eng|machin\w*\s*lern\w*\s*(eng\w*)?|generative\s*ai\s*(eng\w*)?)$/i,
    ],
    canonical: 'Machine Learning Engineer',
  },
  {
    patterns: [
      /^(ds|data\s*sci\w*)$/i,
    ],
    canonical: 'Data Scientist',
  },
  {
    patterns: [
      /^(da|data\s*anal\w*|bi\s*anal\w*)$/i,
    ],
    canonical: 'Data Analyst',
  },
  {
    patterns: [
      /^(pm|apm|prod\w*\s*mang\w*|product\s*manger)$/i,
    ],
    canonical: 'Product Manager',
  },
  {
    patterns: [
      /^tpm$/i,
    ],
    canonical: 'Technical Program Manager',
  },
  {
    patterns: [
      /^(em|eng\w*\s*mang\w*)$/i,
    ],
    canonical: 'Engineering Manager',
  },
  {
    patterns: [
      /^sre$/i,
    ],
    canonical: 'Site Reliability Engineer',
  },
  {
    patterns: [
      /^(devops|dev\s*ops)(\s*(eng|engineer|enegineer))?$/i,
    ],
    canonical: 'DevOps Engineer',
  },
  {
    patterns: [
      /^(qa|sdet|test\s*(eng|engineer))$/i,
    ],
    canonical: 'QA Engineer',
  },
  {
    patterns: [
      /^(ux|ui\/?ux|ui\s*ux)(\s*(des\w*|eng\w*))?$/i,
    ],
    canonical: 'UI/UX Designer',
  },
  {
    patterns: [
      /^(sec|cyber\s*sec\w*|infosec)(\s*(eng|engineer|analyst))?$/i,
    ],
    canonical: 'Security Engineer',
  },
];

const WORD_TYPO_MAP: Record<string, string> = {
  softwar: 'software',
  sofware: 'software',
  softwre: 'software',
  softwear: 'software',
  sofwtare: 'software',
  enginer: 'engineer',
  enegineer: 'engineer',
  engneer: 'engineer',
  engineeer: 'engineer',
  enginner: 'engineer',
  devloper: 'developer',
  develper: 'developer',
  develepor: 'developer',
  manger: 'manager',
  managr: 'manager',
  scientst: 'scientist',
  scintist: 'scientist',
  analst: 'analyst',
  analysit: 'analyst',
  machin: 'machine',
  lerning: 'learning',
  learing: 'learning',
  artifical: 'artificial',
  inteligence: 'intelligence',
  archtect: 'architect',
  architec: 'architect',
  kuberntes: 'kubernetes',
  kubernets: 'kubernetes',
  doker: 'docker',
  pythn: 'python',
  javascrpt: 'javascript',
  typscript: 'typescript',
  algoritms: 'algorithms',
  algoritm: 'algorithm',
  structres: 'structures',
};

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

export function fixSpellingAndGrammar(input: string): string {
  const cleaned = input.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      const lower = word.toLowerCase();
      return WORD_TYPO_MAP[lower] ?? word;
    })
    .join(' ');
}

export interface ResolvedInput {
  resolved: string;
  wasCorrected: boolean;
  reason?: 'abbreviation' | 'spelling';
}

export function resolveRoleInput(raw: string, availableRoles: string[] = []): ResolvedInput {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return { resolved: '', wasCorrected: false };

  // 1. Check direct alias / abbreviation patterns (e.g., sde -> Software Engineer)
  for (const entry of ROLE_ALIASES) {
    if (entry.patterns.some((re) => re.test(trimmed))) {
      const exactFromList = availableRoles.find(
        (r) => r.toLowerCase() === entry.canonical.toLowerCase()
      );
      const finalRole = exactFromList ?? entry.canonical;
      return {
        resolved: finalRole,
        wasCorrected: finalRole.toLowerCase() !== trimmed.toLowerCase(),
        reason: trimmed.length <= 6 ? 'abbreviation' : 'spelling',
      };
    }
  }

  // 2. Fix spelling/grammar token typos
  const spellFixed = fixSpellingAndGrammar(trimmed);

  // 3. Check exact match in availableRoles after spell-fix
  const exactMatch = availableRoles.find(
    (r) => r.toLowerCase() === spellFixed.toLowerCase()
  );
  if (exactMatch) {
    return {
      resolved: exactMatch,
      wasCorrected: exactMatch.toLowerCase() !== trimmed.toLowerCase(),
      reason: 'spelling',
    };
  }

  // 4. Fuzzy edit-distance match against availableRoles + canonical role names
  const candidates = Array.from(
    new Set([...availableRoles, ...ROLE_ALIASES.map((a) => a.canonical)])
  );
  const targetLower = spellFixed.toLowerCase();
  let bestCandidate = '';
  let bestScore = Infinity;

  for (const cand of candidates) {
    const candLower = cand.toLowerCase();
    const dist = levenshtein(targetLower, candLower);
    const maxAllowed = Math.max(2, Math.floor(candLower.length * 0.3));
    if (dist <= maxAllowed && dist < bestScore) {
      bestScore = dist;
      bestCandidate = cand;
    }
  }

  if (bestCandidate) {
    return {
      resolved: bestCandidate,
      wasCorrected: bestCandidate.toLowerCase() !== trimmed.toLowerCase(),
      reason: 'spelling',
    };
  }

  // 5. Title-case spell-fixed fallback if typos were corrected
  if (spellFixed.toLowerCase() !== trimmed.toLowerCase()) {
    const titleCased = spellFixed.replace(/\b\w/g, (ch) => ch.toUpperCase());
    return {
      resolved: titleCased,
      wasCorrected: true,
      reason: 'spelling',
    };
  }

  return { resolved: trimmed, wasCorrected: false };
}

export function resolveCompanyInput(raw: string, companies: string[]): ResolvedInput {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return { resolved: '', wasCorrected: false };

  const exact = companies.find((c) => c.toLowerCase() === trimmed.toLowerCase());
  if (exact) return { resolved: exact, wasCorrected: false };

  const targetLower = trimmed.toLowerCase();
  let best = '';
  let bestDist = Infinity;
  for (const comp of companies) {
    const compLower = comp.toLowerCase();
    const dist = levenshtein(targetLower, compLower);
    const maxAllowed = Math.max(1, Math.floor(compLower.length * 0.34));
    if (dist <= maxAllowed && dist < bestDist) {
      bestDist = dist;
      best = comp;
    }
  }

  if (best) {
    return { resolved: best, wasCorrected: true, reason: 'spelling' };
  }
  return { resolved: trimmed, wasCorrected: false };
}
