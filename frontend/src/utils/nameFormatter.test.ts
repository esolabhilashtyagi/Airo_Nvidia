import { describe, expect, it } from 'vitest';
import { formatCandidateDisplayName } from './nameFormatter';

describe('formatCandidateDisplayName', () => {
  it('omits middle name and keeps first and last name for 3-part names', () => {
    expect(formatCandidateDisplayName('Mayuri Ranganath Lokhande')).toBe('Mayuri Lokhande');
  });

  it('handles multi-middle names by keeping first and last', () => {
    expect(formatCandidateDisplayName('John Michael David Smith')).toBe('John Smith');
  });

  it('keeps 2-part and 1-part names unchanged when under 25 chars', () => {
    expect(formatCandidateDisplayName('Aishwarya Shanker')).toBe('Aishwarya Shanker');
    expect(formatCandidateDisplayName('Aishwarya')).toBe('Aishwarya');
  });

  it('truncates at 25 characters and appends (.....) if length exceeds 25', () => {
    // 33 characters (with middle name dropped: 'Hubert Wolfeschlegelsteinhausen' = 31 chars)
    const longName = 'Hubert Blaine Wolfeschlegelsteinhausen';
    const result = formatCandidateDisplayName(longName);
    // 25 chars + '.....'
    expect(result.length).toBe(30);
    expect(result.endsWith('.....')).toBe(true);
    expect(result.slice(0, 25)).toBe('Hubert Wolfeschlegelstein');
  });

  it('handles empty or whitespace names gracefully', () => {
    expect(formatCandidateDisplayName(null)).toBe('Candidate');
    expect(formatCandidateDisplayName(undefined)).toBe('Candidate');
    expect(formatCandidateDisplayName('')).toBe('Candidate');
    expect(formatCandidateDisplayName('   ')).toBe('Candidate');
  });
});
