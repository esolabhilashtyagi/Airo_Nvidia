interface ThemeSpec {
  id: string;
  bg1: string;
  bg2: string;
  accent1: string;
  accent2: string;
  badge: string;
  motif: 'graph' | 'neural' | 'cloud' | 'database' | 'code' | 'system' | 'shield' | 'pipeline';
}

const DOMAIN_THEMES: Array<{ pattern: RegExp; theme: ThemeSpec }> = [
  {
    pattern: /\b(ai|ml|machine learning|deep learning|generative|llm|llms|neural|nlp|rag|agents?|prompt\w*|pytorch|tensorflow|transformer|attention|embedding|langchain)\b/,
    theme: { id: 'ai', bg1: '#120824', bg2: '#230F42', accent1: '#C084FC', accent2: '#38BDF8', badge: 'AI / ML', motif: 'neural' },
  },
  {
    pattern: /\b(dsa|data structures?|algorithms?|graphs?|trees?|dynamic programming|leetcode|sorting|searching|recursion|linked list|trie|heap)\b/,
    theme: { id: 'dsa', bg1: '#0C1222', bg2: '#1B1438', accent1: '#A855F7', accent2: '#2DD4BF', badge: 'ALGORITHMS', motif: 'graph' },
  },
  {
    pattern: /\b(system design|architectures?|distributed|microservices?|scalab\w*|caching|load balanc\w*|kafka|queue|event[- ]driven|rest)\b/,
    theme: { id: 'sys', bg1: '#0D1326', bg2: '#1F123A', accent1: '#818CF8', accent2: '#F472B6', badge: 'SYSTEMS', motif: 'system' },
  },
  {
    pattern: /\b(cloud|kubernetes|k8s|docker|devops|aws|gcp|azure|terraform|ci\/cd|containers?|linux|deployment|observability)\b/,
    theme: { id: 'cloud', bg1: '#081826', bg2: '#112540', accent1: '#38BDF8', accent2: '#A78BFA', badge: 'CLOUD', motif: 'cloud' },
  },
  {
    pattern: /\b(sql|databases?|postgres\w*|mysql|mongo\w*|redis|data engineering|warehouse|etl|nosql|vector|indexing|sharding)\b/,
    theme: { id: 'db', bg1: '#0A1920', bg2: '#162836', accent1: '#34D399', accent2: '#A855F7', badge: 'DATA', motif: 'database' },
  },
  {
    pattern: /\b(security|auth|oauth|jwt|crypt\w*|iam|zero trust|penetration|owasp)\b/,
    theme: { id: 'sec', bg1: '#180B1E', bg2: '#2A102F', accent1: '#FB7185', accent2: '#C084FC', badge: 'SECURITY', motif: 'shield' },
  },
  {
    pattern: /\b(react|frontend|front-end|web|html|css|tailwind|javascript|typescript|next\.js|ui|ux|angular|vue|backend|apis?|fastapi|django|python|java|golang|rust)\b/,
    theme: { id: 'code', bg1: '#110E24', bg2: '#1E1B3A', accent1: '#A78BFA', accent2: '#22D3EE', badge: 'ENGINEERING', motif: 'code' },
  },
];

const FALLBACK_THEMES: ThemeSpec[] = [
  { id: 'f1', bg1: '#140B24', bg2: '#261242', accent1: '#C084FC', accent2: '#2DD4BF', badge: 'MODULE', motif: 'pipeline' },
  { id: 'f2', bg1: '#0E1528', bg2: '#1E1A42', accent1: '#60A5FA', accent2: '#F472B6', badge: 'TOPIC', motif: 'graph' },
  { id: 'f3', bg1: '#131126', bg2: '#2B133D', accent1: '#E879F9', accent2: '#38BDF8', badge: 'PRACTICE', motif: 'system' },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildMotifSvg(motif: ThemeSpec['motif'], a1: string, a2: string, shift: number): string {
  const dx = (shift % 18) - 9;
  const dy = ((shift >> 4) % 12) - 6;
  switch (motif) {
    case 'neural':
      return `
        <g transform="translate(${270 + dx},${82 + dy})" fill="none" stroke-width="2">
          <line x1="-58" y1="-26" x2="0" y2="-32" stroke="${a1}" stroke-opacity="0.55"/>
          <line x1="-58" y1="-26" x2="0" y2="0" stroke="${a2}" stroke-opacity="0.45"/>
          <line x1="-58" y1="26" x2="0" y2="0" stroke="${a1}" stroke-opacity="0.55"/>
          <line x1="-58" y1="26" x2="0" y2="32" stroke="${a2}" stroke-opacity="0.45"/>
          <line x1="0" y1="-32" x2="58" y2="0" stroke="${a2}" stroke-opacity="0.65"/>
          <line x1="0" y1="0" x2="58" y2="0" stroke="${a1}" stroke-opacity="0.7"/>
          <line x1="0" y1="32" x2="58" y2="0" stroke="${a2}" stroke-opacity="0.65"/>
          <circle cx="-58" cy="-26" r="8" fill="#140D26" stroke="${a1}"/>
          <circle cx="-58" cy="26" r="8" fill="#140D26" stroke="${a2}"/>
          <circle cx="0" cy="-32" r="9" fill="#140D26" stroke="${a1}"/>
          <circle cx="0" cy="0" r="11" fill="#140D26" stroke="${a2}"/>
          <circle cx="0" cy="32" r="9" fill="#140D26" stroke="${a1}"/>
          <circle cx="58" cy="0" r="12" fill="${a1}" fill-opacity="0.22" stroke="${a2}"/>
        </g>`;
    case 'graph':
      return `
        <g transform="translate(${275 + dx},${82 + dy})" fill="none" stroke-width="2">
          <line x1="0" y1="-36" x2="-42" y2="0" stroke="${a1}" stroke-opacity="0.6"/>
          <line x1="0" y1="-36" x2="42" y2="0" stroke="${a2}" stroke-opacity="0.6"/>
          <line x1="-42" y1="0" x2="-62" y2="36" stroke="${a2}" stroke-opacity="0.5"/>
          <line x1="-42" y1="0" x2="-16" y2="36" stroke="${a1}" stroke-opacity="0.5"/>
          <line x1="42" y1="0" x2="16" y2="36" stroke="${a1}" stroke-opacity="0.5"/>
          <line x1="42" y1="0" x2="62" y2="36" stroke="${a2}" stroke-opacity="0.5"/>
          <circle cx="0" cy="-36" r="10" fill="#101528" stroke="${a2}"/>
          <circle cx="-42" cy="0" r="9" fill="#101528" stroke="${a1}"/>
          <circle cx="42" cy="0" r="9" fill="#101528" stroke="${a1}"/>
          <circle cx="-62" cy="36" r="7" fill="#101528" stroke="${a2}"/>
          <circle cx="-16" cy="36" r="7" fill="#101528" stroke="${a1}"/>
          <circle cx="16" cy="36" r="7" fill="#101528" stroke="${a1}"/>
          <circle cx="62" cy="36" r="7" fill="#101528" stroke="${a2}"/>
        </g>`;
    case 'database':
      return `
        <g transform="translate(${278 + dx},${80 + dy})" fill="none" stroke-width="2">
          <ellipse cx="0" cy="-26" rx="40" ry="12" fill="${a1}" fill-opacity="0.16" stroke="${a1}"/>
          <path d="M-40,-26 V24 C-40,31 -22,36 0,36 C22,36 40,31 40,24 V-26" stroke="${a1}"/>
          <path d="M-40,-8 C-40,-1 -22,4 0,4 C22,4 40,-1 40,-8" stroke="${a2}" stroke-opacity="0.8"/>
          <path d="M-40,9 C-40,16 -22,21 0,21 C22,21 40,16 40,9" stroke="${a2}" stroke-opacity="0.6"/>
        </g>`;
    case 'cloud':
      return `
        <g transform="translate(${275 + dx},${82 + dy})" fill="none" stroke-width="2">
          <path d="M-36,18 H38 C50,18 58,9 58,-2 C58,-12 50,-21 40,-22 C35,-36 21,-44 6,-44 C-12,-44 -27,-31 -29,-14 C-42,-12 -52,-1 -52,12 C-52,16 -44,18 -36,18 Z" fill="${a1}" fill-opacity="0.14" stroke="${a1}"/>
          <circle cx="-20" cy="34" r="5" fill="${a2}"/><circle cx="0" cy="34" r="5" fill="${a1}"/><circle cx="20" cy="34" r="5" fill="${a2}"/>
          <line x1="-20" y1="18" x2="-20" y2="29" stroke="${a2}" stroke-opacity="0.7"/>
          <line x1="0" y1="18" x2="0" y2="29" stroke="${a1}" stroke-opacity="0.7"/>
          <line x1="20" y1="18" x2="20" y2="29" stroke="${a2}" stroke-opacity="0.7"/>
        </g>`;
    case 'shield':
      return `
        <g transform="translate(${278 + dx},${82 + dy})" fill="none" stroke-width="2">
          <path d="M0,-42 L38,-26 V6 C38,28 20,42 0,48 C-20,42 -38,28 -38,6 V-26 Z" fill="${a1}" fill-opacity="0.16" stroke="${a1}"/>
          <path d="M-12,2 L-3,12 L15,-8" stroke="${a2}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        </g>`;
    case 'code':
      return `
        <g transform="translate(${274 + dx},${82 + dy})" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <rect x="-56" y="-36" width="112" height="72" rx="10" fill="${a1}" fill-opacity="0.1" stroke="${a1}" stroke-opacity="0.55"/>
          <polyline points="-18,-12 -34,0 -18,12" stroke="${a2}"/>
          <polyline points="18,-12 34,0 18,12" stroke="${a2}"/>
          <line x1="6" y1="-16" x2="-6" y2="16" stroke="${a1}"/>
        </g>`;
    case 'system':
    case 'pipeline':
    default:
      return `
        <g transform="translate(${276 + dx},${82 + dy})" fill="none" stroke-width="2">
          <circle cx="0" cy="0" r="46" stroke="${a1}" stroke-opacity="0.24" stroke-dasharray="5 5"/>
          <rect x="-56" y="-16" width="32" height="32" rx="7" fill="#121024" stroke="${a2}"/>
          <rect x="-16" y="-22" width="32" height="44" rx="8" fill="${a1}" fill-opacity="0.2" stroke="${a1}"/>
          <rect x="24" y="-16" width="32" height="32" rx="7" fill="#121024" stroke="${a2}"/>
          <line x1="-24" y1="0" x2="-16" y2="0" stroke="${a2}"/>
          <line x1="16" y1="0" x2="24" y2="0" stroke="${a2}"/>
        </g>`;
  }
}

function wrapTitleLines(title: string, maxCharsPerLine = 20, maxLines = 4): string[] {
  const words = title.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + ' ' + word).length <= maxCharsPerLine) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        // Put remaining words on the last line if short, otherwise wrap naturally
        continue;
      }
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines - 1);
    kept.push(lines.slice(maxLines - 1).join(' '));
    return kept;
  }
  return lines;
}

export function getModuleThumbnail(title?: string | null): string {
  const rawTitle = (title ?? 'Learning Module').trim() || 'Learning Module';
  const normalized = rawTitle.toLowerCase();
  const h = hashString(normalized);

  const matched = DOMAIN_THEMES.find((entry) => entry.pattern.test(normalized));
  const theme = matched ? matched.theme : FALLBACK_THEMES[h % FALLBACK_THEMES.length];

  const lines = wrapTitleLines(rawTitle, 20, 4);
  const fontSize = lines.length >= 3 ? 13.5 : 15;
  const lineHeight = lines.length >= 3 ? 18 : 20;
  const startY = lines.length >= 3 ? 58 : 66;
  const titleSvg = lines
    .map((line, idx) => {
      const y = startY + idx * lineHeight;
      const fill = idx === 0 ? '#FFFFFF' : '#E2E8F0';
      const weight = idx === 0 ? 700 : 600;
      return `<text x="20" y="${y}" fill="${fill}" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-size="${fontSize}" font-weight="${weight}">${escapeXml(line)}</text>`;
    })
    .join('');

  const angle = 115 + (h % 55);
  const gx = 20 + (h % 60);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 160" width="360" height="160">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%" gradientTransform="rotate(${angle % 45})">
        <stop offset="0%" stop-color="${theme.bg1}"/>
        <stop offset="100%" stop-color="${theme.bg2}"/>
      </linearGradient>
      <radialGradient id="glow" cx="${gx}%" cy="35%" r="65%">
        <stop offset="0%" stop-color="${theme.accent1}" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="${theme.accent1}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="360" height="160" fill="url(#bg)"/>
    <rect width="360" height="160" fill="url(#glow)"/>
    <g stroke="#ffffff" stroke-opacity="0.045" stroke-width="1">
      <line x1="0" y1="40" x2="360" y2="40"/><line x1="0" y1="80" x2="360" y2="80"/><line x1="0" y1="120" x2="360" y2="120"/>
      <line x1="90" y1="0" x2="90" y2="160"/><line x1="180" y1="0" x2="180" y2="160"/><line x1="270" y1="0" x2="270" y2="160"/>
    </g>
    ${buildMotifSvg(theme.motif, theme.accent1, theme.accent2, h)}
    ${titleSvg}
    <rect x="20" y="126" width="${theme.badge.length * 6.8 + 18}" height="19" rx="9.5" fill="${theme.accent1}" fill-opacity="0.18" stroke="${theme.accent1}" stroke-opacity="0.45"/>
    <text x="29" y="139" fill="${theme.accent1}" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-size="9" font-weight="700" letter-spacing="0.8">${escapeXml(theme.badge)}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
