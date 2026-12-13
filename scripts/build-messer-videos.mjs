/**
 * Build-time only. Reads Professor Messer's free course index pages and the
 * YouTube id embedded on each lesson page. Writes titles and ids, not course notes.
 *
 * Usage: node scripts/build-messer-videos.mjs
 */
import { writeFileSync } from 'node:fs';

const COURSES = {
  '220-1201': 'https://www.professormesser.com/free-a-plus-training/220-1201/220-1201-video/220-1201-training-course/',
  '220-1202': 'https://www.professormesser.com/free-a-plus-training/220-1202/220-1202-video/220-1202-training-course/',
  '220-1101': 'https://www.professormesser.com/free-a-plus-training/220-1101/220-1101-video/220-1101-training-course/',
  '220-1102': 'https://www.professormesser.com/free-a-plus-training/220-1102/220-1102-video/220-1102-training-course/',
  'N10-009': 'https://www.professormesser.com/network-plus/n10-009/n10-009-video/n10-009-training-course/',
  'SY0-701': 'https://www.professormesser.com/security-plus/sy0-701/sy0-701-video/sy0-701-comptia-security-plus-course/',
};

const ua = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile Safari/537.36';

function decode(text) {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, '-')
    .replace(/&amp;/g, '&')
    .replace(/&#038;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchText(url) {
  const response = await fetch(url, { redirect: 'follow', headers: { 'user-agent': ua } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const html = await response.text();
  if (/Just a moment|cf-browser-verification/i.test(html.slice(0, 2500))) throw new Error(`blocked ${url}`);
  return html;
}

function lessonsFromCourse(html) {
  const lessons = [];
  let objective = null;
  let objectiveTitle = null;
  const tokens = html.split(/(?=<h3\b|href=)/);
  for (const token of tokens) {
    const heading = token.match(/<h3[^>]*>([\s\S]*?)<\/h3>/);
    if (heading) {
      const text = decode(heading[1]);
      const match = text.match(/^(\d+\.\d+)\s*-\s*(.+)$/);
      if (match) {
        objective = match[1];
        objectiveTitle = match[2].trim();
      }
      continue;
    }
    const link = token.match(/href=([^\s>]+)[^>]*>\s*([^<]*\(\d+:\d+\))\s*<\/a>/);
    if (!link || !objective) continue;
    const rawHref = link[1].replace(/^["']|["']$/g, '');
    const href = rawHref.startsWith('http') ? rawHref : new URL(rawHref, 'https://www.professormesser.com').href;
    const title = decode(link[2]).replace(/\s*\(\d+:\d+\)\s*$/, '').trim();
    if (!title || !href.includes('professormesser.com')) continue;
    lessons.push({ objective, objectiveTitle, title, page: href });
  }
  return lessons;
}

async function youtubeId(pageUrl) {
  const html = await fetchText(pageUrl);
  const embed = html.match(/youtube\.com\/embed\/([A-Za-z0-9_-]{11})/);
  if (!embed) throw new Error('no embed');
  return embed[1];
}

async function authorIsMesser(youtubeIdValue) {
  const endpoint = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${youtubeIdValue}`)}`;
  const response = await fetch(endpoint, { headers: { 'user-agent': ua } });
  if (!response.ok) throw new Error(`oembed ${response.status}`);
  const meta = await response.json();
  return meta.author_name === 'Professor Messer';
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

const exams = {};
const failures = [];
for (const [cert, indexUrl] of Object.entries(COURSES)) {
  let html;
  try {
    html = await fetchText(indexUrl);
  } catch (error) {
    failures.push(`${cert} index ${error.message}`);
    exams[cert] = [];
    continue;
  }
  const lessons = lessonsFromCourse(html);
  console.log(cert, 'lessons', lessons.length);
  const rows = await mapPool(lessons, 6, async (lesson) => {
    try {
      const id = await youtubeId(lesson.page);
      return { ...lesson, youtubeId: id };
    } catch (error) {
      failures.push(`${cert} ${lesson.objective} ${lesson.title}: ${error.message}`);
      return null;
    }
  });
  const kept = rows.filter(Boolean);
  const uniqueIds = [...new Set(kept.map((row) => row.youtubeId))];
  const verified = new Set();
  await mapPool(uniqueIds, 4, async (id) => {
    try {
      if (await authorIsMesser(id)) verified.add(id);
      else failures.push(`${cert} ${id} author was not Professor Messer`);
    } catch (error) {
      failures.push(`${cert} ${id} ${error.message}`);
    }
  });
  exams[cert] = kept
    .filter((row) => verified.has(row.youtubeId))
    .map((row) => ({
      objective: row.objective,
      objectiveTitle: row.objectiveTitle,
      title: row.title,
      youtubeId: row.youtubeId,
    }));
  console.log(cert, 'verified', exams[cert].length);
}

const out = {
  source: 'Professor Messer course pages. Each youtubeId is the embed on that lesson page, and YouTube oEmbed named Professor Messer as the author.',
  checked: new Date().toISOString().slice(0, 10),
  exams,
};
writeFileSync('src/data/messer-videos.json', `${JSON.stringify(out, null, 2)}\n`);
const total = Object.values(exams).reduce((sum, rows) => sum + rows.length, 0);
console.log(`wrote ${total} videos, ${failures.length} failures`);
if (failures.length) console.log(failures.slice(0, 30).join('\n'));
if (total < 50) process.exit(1);
