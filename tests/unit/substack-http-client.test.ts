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
});
