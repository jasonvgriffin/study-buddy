import { describe, expect, it } from 'vitest';
import catalogFile from '../data/messer-videos.json';
import { questionVideoLink, youtubeSearchHref, type MesserCatalogVideo } from './questionVideo';

const catalog: Record<string, MesserCatalogVideo[]> = {
  '220-1201': [
    { objective: '1.1', objectiveTitle: 'Laptop Hardware', title: 'Laptop Hardware', youtubeId: 'zODZ0i-Iark' },
    { objective: '1.2', objectiveTitle: 'Mobile Device Configuration', title: 'Connecting Mobile Devices', youtubeId: 'Iis2-_89YvQ' },
    { objective: '1.2', objectiveTitle: 'Mobile Device Configuration', title: 'Mobile Device Accessories', youtubeId: '14iM8lLBS0c' },
    { objective: '2.1', objectiveTitle: 'Ports and Protocols', title: 'Introduction to IP', youtubeId: 'aaaaaaaaaaa' },
    { objective: '2.1', objectiveTitle: 'Ports and Protocols', title: 'Common Ports', youtubeId: '_qGlbfZ44hg' },
    { objective: '3.2', objectiveTitle: 'Cables and Connectors', title: 'Network Cables', youtubeId: '29X5Ho3m2KU' },
    { objective: '3.2', objectiveTitle: 'Cables and Connectors', title: '568A and 568B Colors', youtubeId: '1w42VC2_JYo' },
  ],
};

describe('question video links', () => {
  it('hides the link when the subject is not a CompTIA exam and the card has no verified lesson', () => {
    expect(
      questionVideoLink(
        { certId: null, objective: '1.1', objectiveTitle: 'Laptop Hardware', domainName: null, question: 'Laptop batteries' },
        catalog,
      ),
    ).toBeNull();
    expect(
      questionVideoLink(
        { certId: 'biology', objective: null, objectiveTitle: null, domainName: 'Cells', question: 'What is a nucleus?' },
        catalog,
      ),
    ).toBeNull();
  });

  it('uses the only course video for an objective', () => {
    const link = questionVideoLink(
      {
        certId: '220-1201',
        objective: '1.1',
        objectiveTitle: 'Laptop Hardware',
        domainName: 'Mobile Devices',
        question: 'Which battery is common in a laptop?',
      },
      catalog,
    );
    expect(link).toEqual({
      kind: 'video',
      href: 'https://www.youtube.com/watch?v=zODZ0i-Iark',
      label: 'Watch the Messer video',
    });
  });

  it('picks one video when its title matches and the others do not', () => {
    const link = questionVideoLink(
      {
        certId: '220-1201',
        objective: '2.1',
        objectiveTitle: 'Ports and Protocols',
        domainName: 'Networking',
        question: 'Which common ports does HTTPS use?',
      },
      catalog,
    );
    expect(link?.kind).toBe('video');
    expect(link?.href).toBe('https://www.youtube.com/watch?v=_qGlbfZ44hg');
  });

  it('matches a standard code inside a longer token, such as T568B', () => {
    const link = questionVideoLink(
      {
        certId: '220-1201',
        objective: '3.2',
        objectiveTitle: 'Cables and Connectors',
        domainName: 'Hardware',
        question: 'Which cable color order is T568B?',
      },
      catalog,
    );
    expect(link?.href).toBe('https://www.youtube.com/watch?v=1w42VC2_JYo');
  });

  it('searches instead of guessing when several videos fit the objective equally', () => {
    const link = questionVideoLink(
      {
        certId: '220-1201',
        objective: '1.2',
        objectiveTitle: 'Mobile Device Configuration',
        domainName: 'Mobile Devices',
        question: 'A technician configures a phone.',
      },
      catalog,
    );
    expect(link?.kind).toBe('search');
    expect(link?.href).toBe(youtubeSearchHref('Professor Messer 220-1201 1.2 Mobile Device Configuration'));
    expect(link?.label).toBe('Search Professor Messer videos');
  });

  it('searches when the objective is not in the course map', () => {
    const link = questionVideoLink(
      {
        certId: '220-1201',
        objective: '9.9',
        objectiveTitle: 'Rivers',
        domainName: 'Waterways',
        question: 'Which river runs through Cairo?',
      },
      catalog,
    );
    expect(link?.kind).toBe('search');
    expect(link?.href).toContain('search_query=');
    expect(link?.href).toContain('Professor');
    expect(link?.href).not.toContain('watch?v=');
  });

  it('prefers the verified lesson link from the PDF over the objective map', () => {
    const link = questionVideoLink(
      {
        certId: '220-1201',
        objective: '2.1',
        objectiveTitle: 'Ports and Protocols',
        domainName: 'Networking',
        question: 'unrelated words',
        lessonUrl: 'https://professormesser.link/1201020102',
      },
      catalog,
    );
    expect(link).toEqual({
      kind: 'video',
      href: 'https://www.youtube.com/watch?v=_qGlbfZ44hg',
      label: 'Watch the Messer video',
    });
  });
});

describe('bundled Messer catalog', () => {
  it('stores only real YouTube ids taken from the course pages', () => {
    const exams = catalogFile.exams as Record<string, MesserCatalogVideo[]>;
    expect(Object.keys(exams).sort()).toEqual(['220-1101', '220-1102', '220-1201', '220-1202', 'N10-009', 'SY0-701']);
    for (const rows of Object.values(exams)) {
      expect(rows.length).toBeGreaterThan(10);
      for (const row of rows) {
        expect(row.youtubeId).toMatch(/^[A-Za-z0-9_-]{11}$/);
        expect(row.objective).toMatch(/^\d+\.\d+$/);
        expect(row.title.length).toBeGreaterThan(0);
      }
    }
    const laptop = exams['220-1201'].find((row) => row.objective === '1.1' && row.title === 'Laptop Hardware');
    expect(laptop?.youtubeId).toBe('zODZ0i-Iark');
    const ports = exams['220-1201'].find((row) => row.title === 'Common Ports');
    expect(ports?.youtubeId).toBe('_qGlbfZ44hg');
  });

  it('links a 220-1201 laptop question to the course video and does not invent one for a river question', () => {
    const laptop = questionVideoLink({
      certId: '220-1201',
      objective: '1.1',
      objectiveTitle: 'Laptop Hardware',
      domainName: 'Mobile Devices',
      question: 'Which component is replaced when a laptop battery will not hold a charge?',
    });
    expect(laptop?.href).toBe('https://www.youtube.com/watch?v=zODZ0i-Iark');
    const river = questionVideoLink({
      certId: '220-1201',
      objective: null,
      objectiveTitle: null,
      domainName: null,
      question: 'Which river runs through Cairo?',
    });
    expect(river?.kind).toBe('search');
    expect(river?.href.startsWith('https://www.youtube.com/results?search_query=')).toBe(true);
  });
});
