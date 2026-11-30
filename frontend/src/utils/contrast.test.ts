import { describe, expect, it } from 'vitest';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('AAIRO semantic token WCAG AA contrast', () => {
  const bodyPairs: Array<{ label: string; fg: string; bg: string }> = [
    { label: 'User bubble body text on violet-600', fg: '#ffffff', bg: '#7c3aed' },
    { label: 'User bubble body text on indigo-600', fg: '#ffffff', bg: '#4f46e5' },
    { label: 'User bubble YOU label (violet-100 on indigo-600)', fg: '#ede9fe', bg: '#4f46e5' },
    { label: 'Assistant bubble body text (slate-800 on white)', fg: '#1e293b', bg: '#ffffff' },
    { label: 'Assistant bubble label (slate-500 on white)', fg: '#64748b', bg: '#ffffff' },
    { label: 'Primary button (white on violet-700)', fg: '#ffffff', bg: '#6d28d9' },
    { label: 'Disabled Send button (slate-600 on slate-200)', fg: '#475569', bg: '#e2e8f0' },
    { label: 'Tinted violet chip (violet-800 on violet-50)', fg: '#5b21b6', bg: '#f5f3ff' },
    { label: 'Active Pace / emerald badge (emerald-700 on emerald-50)', fg: '#047857', bg: '#ecfdf5' },
  ];

  it.each(bodyPairs)('$label meets WCAG AA (>= 4.5:1)', ({ fg, bg }) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
