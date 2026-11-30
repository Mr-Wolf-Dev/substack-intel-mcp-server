import { gotScraping } from 'got-scraping';
import type { SubstackSource } from '../ports/substack-source.js';

const ARCHIVE_PAGE_SIZE = 25;
const MAX_POSTS = 50;

/**
 * HTTP-only Substack client fetching public `/api/v1/archive` JSON with `/feed` RSS fallback.
 */
export class SubstackHttpClient implements SubstackSource {
  /**
   * Substack answers HTTP 400 for `limit` > 25, so the archive is read in pages of at most
   * `ARCHIVE_PAGE_SIZE` using the `cursor` value returned as `nextCursor` (the API rejects `offset`). Returns `{ posts }`, or `null` when the first page fails.
   * If a later page fails, the posts already collected are kept.
   */
  async fetchArchive(
    publicationUrl: string,
    sort: 'new' | 'top',
    limit: number,
  ): Promise<unknown | null> {
    const target = Math.max(1, Math.min(MAX_POSTS, limit));
    const posts: unknown[] = [];
    let cursor: string | null = null;

    while (posts.length < target) {
      const pageSize = Math.min(ARCHIVE_PAGE_SIZE, target - posts.length);
      const page = await this.fetchArchivePage(publicationUrl, sort, pageSize, cursor);
      if (page === null) {
        return posts.length > 0 ? { posts } : null;
      }
      posts.push(...page.posts);
      if (page.posts.length < pageSize || !page.nextCursor) break;
      cursor = page.nextCursor;
    }
    return { posts: posts.slice(0, target) };
  }

  private async fetchArchivePage(
    publicationUrl: string,
    sort: 'new' | 'top',
    pageSize: number,
    cursor: string | null,
  ): Promise<{ posts: unknown[]; nextCursor: string | null } | null> {
    let url = `${publicationUrl}/api/v1/archive?sort=${sort}&limit=${pageSize}`;
    if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
    try {
      const res = await gotScraping({
        url,
        http2: false,
        timeout: { request: 15000 },
        throwHttpErrors: false,
        headers: { Accept: 'application/json' },
      });
      if (res.statusCode < 200 || res.statusCode >= 300) {
        return null;
      }
      const body = JSON.parse(res.body) as unknown;
      if (Array.isArray(body)) return { posts: body, nextCursor: null };
      const obj = body as { posts?: unknown; nextCursor?: unknown };
      if (!Array.isArray(obj?.posts)) return null;
      return {
        posts: obj.posts,
        nextCursor: typeof obj.nextCursor === 'string' && obj.nextCursor ? obj.nextCursor : null,
      };
    } catch {
      return null;
    }
  }

  async fetchRssFeed(publicationUrl: string): Promise<string | null> {
    const url = `${publicationUrl}/feed`;
    try {
      const res = await gotScraping({
        url,
        http2: false,
        timeout: { request: 15000 },
        throwHttpErrors: false,
        headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
      });
      if (res.statusCode < 200 || res.statusCode >= 300) {
        return null;
      }
      return res.body ?? null;
    } catch {
      return null;
    }
  }
}
