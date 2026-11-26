import { gotScraping } from 'got-scraping';
import type { SubstackSource } from '../ports/substack-source.js';

/**
 * HTTP-only Substack client fetching public `/api/v1/archive` JSON with `/feed` RSS fallback.
 */
export class SubstackHttpClient implements SubstackSource {
  async fetchArchive(
    publicationUrl: string,
    sort: 'new' | 'top',
    limit: number,
  ): Promise<unknown | null> {
    const safeLimit = Math.max(1, Math.min(50, limit));
    const url = `${publicationUrl}/api/v1/archive?sort=${sort}&limit=${safeLimit}`;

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
      return JSON.parse(res.body) as unknown;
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
