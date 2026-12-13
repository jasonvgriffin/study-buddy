import links from '../data/lesson-links.json';
import catalogFile from '../data/messer-videos.json';
import { isCertId } from './comptia';
import { watchUrl } from './lessons';

export type MesserCatalogVideo = {
  objective: string;
  objectiveTitle: string;
  title: string;
  youtubeId: string;
};

export type QuestionVideoLink = {
  /** A specific lesson, or a YouTube search when no lesson is a confident match. */
  kind: 'video' | 'search';
  href: string;
  label: string;
};

type Catalog = Record<string, MesserCatalogVideo[]>;

const bundled = catalogFile.exams as Catalog;
const lessonMap = links as Record<string, { youtubeId?: string }>;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

const STOP = new Set([
  'the', 'and', 'for', 'with', 'your', 'from', 'that', 'this', 'are', 'was', 'you', 'not',
  'how', 'what', 'which', 'when', 'where', 'into', 'onto', 'over', 'than', 'then', 'its',
  'their', 'have', 'has', 'can', 'using', 'used', 'use', 'does', 'did', 'will', 'would',
  'should', 'about', 'via', 'all', 'any', 'but', 'out', 'our',
]);

function tokens(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .map((word) => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word))
    .filter((word) => word.length > 2 && !STOP.has(word));
  return [...new Set(words)];
}

/** "T568B" should count as the title token "568b", not as a different word. */
function tokenHit(titleToken: string, hay: Set<string>): boolean {
  if (hay.has(titleToken)) return true;
  if (titleToken.length < 4) return false;
  for (const word of hay) {
    if (word.length < 4) continue;
    if (word.includes(titleToken) || titleToken.includes(word)) return true;
  }
  return false;
}

function objectiveKey(value: string | null | undefined): string {
  return (value ?? '').match(/\d+\.\d+/)?.[0] ?? '';
}

export function youtubeSearchHref(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query.replace(/\s+/g, ' ').trim())}`;
}

function searchLink(certId: string, topic: string): QuestionVideoLink {
  const query = ['Professor Messer', certId, topic].filter(Boolean).join(' ');
  return { kind: 'search', href: youtubeSearchHref(query), label: 'Search Professor Messer videos' };
}

function videoLink(youtubeId: string): QuestionVideoLink | null {
  if (!YOUTUBE_ID.test(youtubeId)) return null;
  return { kind: 'video', href: `https://www.youtube.com/watch?v=${youtubeId}`, label: 'Watch the Messer video' };
}

/**
 * Professor Messer video for one question.
 * A verified PDF lesson link wins. Otherwise a CompTIA objective with one course
 * video uses that video, and an objective with several videos uses one only when
 * its title is a clearer match than the others. Anything less confident is a
 * YouTube search for Professor Messer and that objective. Other subjects get no link.
 */
export function questionVideoLink(
  input: {
    certId: string | null | undefined;
    objective: string | null | undefined;
    objectiveTitle: string | null | undefined;
    domainName: string | null | undefined;
    question: string;
    lessonUrl?: string | null;
    videoStartSec?: number | null;
  },
  catalog: Catalog = bundled,
): QuestionVideoLink | null {
  const known = input.lessonUrl ? lessonMap[input.lessonUrl] : undefined;
  if (known?.youtubeId && YOUTUBE_ID.test(known.youtubeId)) {
    const href = watchUrl(input.lessonUrl ?? null, input.videoStartSec ?? null);
    if (href?.includes('youtube.com/watch')) {
      return { kind: 'video', href, label: 'Watch the Messer video' };
    }
  }

  if (!isCertId(input.certId)) return null;
  const videos = (catalog[input.certId] ?? []).filter((video) => YOUTUBE_ID.test(video.youtubeId));
  const objective = objectiveKey(input.objective);
  const topic = [objective, input.objectiveTitle, !objective ? input.domainName : ''].filter(Boolean).join(' ');
  const hay = new Set(tokens(`${input.question} ${input.objectiveTitle ?? ''}`));
  const pool = objective ? videos.filter((video) => video.objective === objective) : videos;
  if (objective && pool.length === 1) return videoLink(pool[0].youtubeId);
  if (!pool.length) return searchLink(input.certId, topic);

  const ranked = pool
    .map((video) => ({ video, score: tokens(video.title).filter((word) => tokenHit(word, hay)).length }))
    .sort((a, b) => b.score - a.score || a.video.title.length - b.video.title.length);
  const best = ranked[0];
  const second = ranked[1]?.score ?? 0;
  // No objective means the whole course is in play, so the title has to be a clearer hit.
  const minScore = objective ? 2 : 3;
  if (best && best.score >= minScore && best.score > second) return videoLink(best.video.youtubeId);
  return searchLink(input.certId, topic);
}
