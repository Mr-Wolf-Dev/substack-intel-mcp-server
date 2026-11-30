import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { SubstackHttpClient } from '../../src/adapters/substack-http-client.js';

const server = setupServer();

describe('SubstackHttpClient', () => {
  beforeAll(() => server.listen());
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('fetches archive JSON and falls back to RSS when archive returns 403', async () => {
    server.use(
      http.get('https://pub1.substack.com/api/v1/archive', () =>
        HttpResponse.json({ posts: [{ id: 10, title: 'Archive Post' }] }),
      ),
      http.get('https://pub2.substack.com/api/v1/archive', () =>
        HttpResponse.text('Forbidden', { status: 403 }),
      ),
      http.get('https://pub2.substack.com/feed', () =>
        HttpResponse.text('<rss><channel><item><title>RSS Fallback</title></item></channel></rss>'),
      ),
    );

    const client = new SubstackHttpClient();
    const a1 = await client.fetchArchive('https://pub1.substack.com', 'new', 5);
    const a2 = await client.fetchArchive('https://pub2.substack.com', 'new', 5);
    const rss = await client.fetchRssFeed('https://pub2.substack.com');

    expect((a1 as { posts: unknown[] }).posts).toHaveLength(1);
    expect(a2).toBeNull();
    expect(rss).toContain('RSS Fallback');
  });

  /** Mimics the real API: limit > 25 -> 400, `offset` param -> 400, pagination via `cursor`/`nextCursor`. */
  function archiveHandler(total: number, seen: string[]) {
    return ({ request }: { request: Request }) => {
      const u = new URL(request.url);
      const limit = Number(u.searchParams.get('limit'));
      if (limit > 25 || u.searchParams.has('offset')) {
        return HttpResponse.text('Bad Request', { status: 400 });
      }
      const cursor = u.searchParams.get('cursor');
      const offset = cursor ? (JSON.parse(atob(cursor)) as { offset: number }).offset : 0;
      seen.push(`${offset}:${limit}`);
      const n = Math.max(0, Math.min(limit, total - offset));
      const nextOffset = offset + n;
      return HttpResponse.json({
        posts: Array.from({ length: n }, (_, i) => ({ id: offset + i + 1 })),
        nextCursor: nextOffset < total ? btoa(JSON.stringify({ offset: nextOffset })) : null,
      });
    };
  }

  it('paginates the archive in pages of at most 25 when limit exceeds 25', async () => {
    const seen: string[] = [];
    server.use(http.get('https://big.substack.com/api/v1/archive', archiveHandler(60, seen)));
    const client = new SubstackHttpClient();
    const res = (await client.fetchArchive('https://big.substack.com', 'top', 40)) as {
      posts: Array<{ id: number }>;
    };
    expect(res.posts).toHaveLength(40);
    expect(res.posts[39]?.id).toBe(40);
    expect(seen).toEqual(['0:25', '25:15']);
  });

  it('stops paginating when the publication has fewer posts than requested', async () => {
    const seen: string[] = [];
    server.use(http.get('https://small.substack.com/api/v1/archive', archiveHandler(10, seen)));
    const client = new SubstackHttpClient();
    const res = (await client.fetchArchive('https://small.substack.com', 'new', 50)) as {
      posts: unknown[];
    };
    expect(res.posts).toHaveLength(10);
    expect(seen).toHaveLength(1);
  });

  it('keeps the posts already collected when a later page fails', async () => {
    server.use(
      http.get('https://flaky.substack.com/api/v1/archive', ({ request }) => {
        if (new URL(request.url).searchParams.has('cursor')) {
          return HttpResponse.text('boom', { status: 500 });
        }
        return HttpResponse.json({
          posts: Array.from({ length: 25 }, (_, i) => ({ id: i })),
          nextCursor: btoa(JSON.stringify({ offset: 25 })),
        });
      }),
    );
    const client = new SubstackHttpClient();
    const res = (await client.fetchArchive('https://flaky.substack.com', 'new', 40)) as {
      posts: unknown[];
    };
    expect(res.posts).toHaveLength(25);
  });
});
