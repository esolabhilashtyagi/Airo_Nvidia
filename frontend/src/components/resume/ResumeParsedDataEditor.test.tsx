// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ResumeParsedDataEditor } from './ResumeParsedDataEditor';

describe('ResumeParsedDataEditor', () => {
  it('correctly maps raw JSON containing structured objects without showing Raw JSON toggle or [object Object]', () => {
    const rawData = {
      contact_info: {
        full_name: 'Amir Siddiqui',
        email: 'amirsiddiqui.in@gmail.com',
        phone: '+91 8791986707',
        location: { city: 'Noida', country: 'India' },
        links: ['github.com/amirsiddiqui'],
      },
      skills: ['React.js', 'Next.js', 'TypeScript'],
      education: [
        {
          institution: 'JIIT Noida',
          degree: 'Integrated BTech+MTech in CSE',
          graduation_year: 2024,
        },
        {
          raw_entry: 'Delhi Public School · High School',
          year: 2018,
        },
      ],
      experience: [
        {
          title: 'Senior Frontend Engineer',
          company: 'Alloc8',
          date_range: '2023 - Present',
          responsibilities: [
            'Architected transactional interfaces with third-party SDKs.',
            'Built real-time analytics dashboards.',
          ],
        },
      ],
      projects: [
        {
          name: 'Flow3 Project',
          description: 'Winner at India largest Web3 hackathon.',
          technologies: ['Solidity', 'React', 'Ethers.js'],
          url: 'https://github.com/amirsiddiqui/flow3',
        },
      ],
      awards: [
        {
          title: 'EthIndia Hackathon Winner',
          year: '2024',
          description: 'Flow3 Project',
        },
      ],
    };

    const handleChange = vi.fn();
    render(<ResumeParsedDataEditor value={JSON.stringify(rawData)} onChange={handleChange} />);

    // 1. Raw JSON button should NOT be present on the UI
    expect(screen.queryByText('Raw JSON')).toBeNull();

    // 2. Contact details correctly mapped
    expect(screen.getByDisplayValue('Amir Siddiqui')).toBeTruthy();
    expect(screen.getByDisplayValue('amirsiddiqui.in@gmail.com')).toBeTruthy();
    expect(screen.getByDisplayValue('+91 8791986707')).toBeTruthy();
    expect(screen.getByDisplayValue('Noida, India')).toBeTruthy();
    expect(screen.getByText('github.com/amirsiddiqui')).toBeTruthy();

    // 3. Education mapped into distinct fields
    expect(screen.getByDisplayValue('Integrated BTech+MTech in CSE')).toBeTruthy();
    expect(screen.getByDisplayValue('JIIT Noida')).toBeTruthy();
    expect(screen.getByDisplayValue('2024')).toBeTruthy();
    expect(screen.getByDisplayValue('Delhi Public School · High School')).toBeTruthy();
    expect(screen.getByDisplayValue('2018')).toBeTruthy();

    // 4. Experience mapped into title, company, dates, and responsibilities
    expect(screen.getByDisplayValue('Senior Frontend Engineer')).toBeTruthy();
    expect(screen.getByDisplayValue('Alloc8')).toBeTruthy();
    expect(screen.getByDisplayValue('2023 - Present')).toBeTruthy();
    expect(screen.getByDisplayValue('Architected transactional interfaces with third-party SDKs.')).toBeTruthy();

    // 5. Projects MUST NOT be [object Object]
    expect(screen.queryByDisplayValue('[object Object]')).toBeNull();
    expect(screen.getByDisplayValue('Flow3 Project')).toBeTruthy();
    expect(screen.getByDisplayValue('Winner at India largest Web3 hackathon.')).toBeTruthy();
    expect(screen.getByText('Solidity')).toBeTruthy();
    expect(screen.getByText('React')).toBeTruthy();
    expect(screen.getByDisplayValue('https://github.com/amirsiddiqui/flow3')).toBeTruthy();

    // 6. Awards normalized
    expect(screen.getByDisplayValue(/EthIndia Hackathon Winner/)).toBeTruthy();
  });

  it('allows editing fields and calls onChange with updated JSON', () => {
    const rawData = {
      contact_info: { full_name: 'Amir' },
      education: [{ degree: 'B.Tech', institution: 'JIIT', graduation_year: 2024 }],
      projects: [{ name: 'Project Alpha', description: 'Alpha description' }],
    };

    const handleChange = vi.fn();
    render(<ResumeParsedDataEditor value={JSON.stringify(rawData)} onChange={handleChange} />);

    // Edit full name
    const nameInput = screen.getByDisplayValue('Amir');
    fireEvent.change(nameInput, { target: { value: 'Amir Siddiqui' } });

    expect(handleChange).toHaveBeenCalled();
    const lastCallArg = JSON.parse(handleChange.mock.calls[0][0]);
    expect(lastCallArg.contact_info.full_name).toBe('Amir Siddiqui');
  });
});
