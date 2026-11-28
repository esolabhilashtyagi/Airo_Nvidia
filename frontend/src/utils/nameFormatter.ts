/**
 * Formats a candidate's display name according to the following rules:
 * 1. If a name has multiple parts (first, middle, last), omit middle names to show "First Last"
 *    (e.g., "Mayuri Ranganath Lokhande" -> "Mayuri Lokhande").
 * 2. If the formatted name exceeds 25 characters, truncate at character 25 and append ".....".
 */
export function formatCandidateDisplayName(rawName?: string | null): string {
  if (!rawName) return 'Candidate';
  const trimmed = rawName.trim();
  if (!trimmed) return 'Candidate';

  const parts = trimmed.split(/\s+/).filter(Boolean);
  let formatted = '';

  if (parts.length > 2) {
    // Keep first and last name, omitting middle names
    formatted = `${parts[0]} ${parts[parts.length - 1]}`;
  } else {
    formatted = parts.join(' ');
  }

  // 25-character limit rule: if longer than 25 chars, truncate at 25 and append '.....'
  if (formatted.length > 25) {
    return `${formatted.slice(0, 25)}.....`;
  }

  return formatted;
}
