import * as cheerio from 'cheerio';
import type { SubstackPost, SubstackPublicationStats } from './substack-schema.js';

export interface RawSubstackPost {
  id?: number | string;
  title?: string;
  subtitle?: string | null;
  slug?: string;
  canonical_url?: string;
  type?: string;
  audience?: string;
  post_date?: string;
  wordcount?: number | null;
  reaction_count?: number;
  comment_count?: number;
  restacks?: number;
  podcast_duration?: number | null;
  cover_image?: string | null;
  truncated_body_text?: string | null;
  publishedBylines?: Array<{ name?: string }>;
}

/**
 * Normalizes Substack `/api/v1/archive` payloads (supporting both array and `{ posts: [...] }` shapes).
 */
export function parseArchivePosts(
  publicationUrl: string,
  rawPayload: unknown,
  limit = 50,
): SubstackPost[] {
  const list: RawSubstackPost[] = Array.isArray(rawPayload)
    ? (rawPayload as RawSubstackPost[])
    : rawPayload && typeof rawPayload === 'object' && Array.isArray((rawPayload as { posts?: unknown[] }).posts)
      ? ((rawPayload as { posts: RawSubstackPost[] }).posts)
      : [];

  return list.slice(0, limit).map((raw) => {
    const slug = raw.slug ?? null;
    const url = raw.canonical_url ?? (slug ? `${publicationUrl}/p/${slug}` : publicationUrl);
    const authors = (raw.publishedBylines ?? [])
      .map((b) => b.name?.trim())
      .filter((v): v is string => Boolean(v));

    return {
      postId: String(raw.id ?? slug ?? url),
      publicationUrl,
      title: raw.title?.trim() || slug || 'Untitled',
      subtitle: raw.subtitle?.trim() || null,
      slug,
      url,
      type: raw.type ?? 'newsletter',
      audience: raw.audience ?? 'everyone',
      postDate: raw.post_date ?? null,
      wordCount: typeof raw.wordcount === 'number' ? raw.wordcount : null,
      reactionsCount: typeof raw.reaction_count === 'number' ? raw.reaction_count : 0,
      commentsCount: typeof raw.comment_count === 'number' ? raw.comment_count : 0,
      restacksCount: typeof raw.restacks === 'number' ? raw.restacks : 0,
      authors,
      podcastDurationSeconds: typeof raw.podcast_duration === 'number' ? raw.podcast_duration : null,
      coverImage: raw.cover_image ?? null,
      previewText: raw.truncated_body_text?.trim() || null,
      sourceFeed: 'archive_api',
    };
  });
}

/**
 * Fallback parser for Substack `/feed` RSS XML when the archive JSON API is unavailable.
 */
export function parseRssFeedPosts(
  publicationUrl: string,
  xml: string,
  limit = 50,
): SubstackPost[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const posts: SubstackPost[] = [];

  $('item').each((_, el) => {
    if (posts.length >= limit) return;
    const item = $(el);
    const title = item.find('title').first().text().trim() || 'Untitled';
    const url = item.find('link').first().text().trim() || publicationUrl;
    const description = item.find('description').first().text().trim() || null;
    const pubDate = item.find('pubDate').first().text().trim() || null;
    const creator = item.find('dc\\:creator, creator').first().text().trim();
    const guid = item.find('guid').first().text().trim() || url;

    posts.push({
      postId: guid,
      publicationUrl,
      title,
      subtitle: null,
      slug: null,
      url,
      type: 'newsletter',
      audience: 'unknown',
      postDate: pubDate,
      wordCount: null,
      reactionsCount: null,
      commentsCount: null,
      restacksCount: null,
      authors: creator ? [creator] : [],
      podcastDurationSeconds: null,
      coverImage: null,
      previewText: description ? description.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300) : null,
      sourceFeed: 'rss_feed',
    });
  });

  return posts;
}

/**
 * Filters Substack posts by keyword and audience tier.
 */
export function filterSubstackPosts(
  posts: SubstackPost[],
  options: { keyword?: string; audience?: 'all' | 'everyone' | 'only_paid' },
): SubstackPost[] {
  const kw = options.keyword?.trim().toLowerCase();
  const audience = options.audience ?? 'all';

  return posts.filter((p) => {
    if (audience !== 'all' && p.audience !== audience) {
      return false;
    }
    if (kw) {
      const hay = `${p.title} ${p.subtitle ?? ''} ${p.previewText ?? ''} ${p.authors.join(' ')}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

/**
 * Computes engagement and cadence summary stats for a Substack publication.
 */
export function computePublicationStats(
  publicationUrl: string,
  posts: SubstackPost[],
): SubstackPublicationStats {
  const totalReactions = posts.reduce((acc, p) => acc + (p.reactionsCount ?? 0), 0);
  const totalComments = posts.reduce((acc, p) => acc + (p.commentsCount ?? 0), 0);
  const withReactions = posts.filter((p) => p.reactionsCount !== null).length;
  const paidCount = posts.filter((p) => p.audience === 'only_paid').length;

  return {
    publicationUrl,
    postCount: posts.length,
    freeCount: posts.filter((p) => p.audience === 'everyone').length,
    paidCount,
    totalReactions,
    totalComments,
    avgReactionsPerPost: withReactions > 0 ? Number((totalReactions / withReactions).toFixed(1)) : 0,
    latestPostDate: posts[0]?.postDate ?? null,
  };
}
