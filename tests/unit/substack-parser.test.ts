import { describe, expect, it } from 'vitest';
import {
  computePublicationStats,
  filterSubstackPosts,
  parseArchivePosts,
  parseRssFeedPosts,
} from '../../src/domain/substack-parser.js';
import { normalizePublicationUrl, parseActorInput } from '../../src/domain/substack-schema.js';

describe('substack-schema', () => {
  it('normalizes slugs, substack domains, and custom domains', () => {
    expect(normalizePublicationUrl('pragmaticengineer')).toBe('https://pragmaticengineer.substack.com');
    expect(normalizePublicationUrl('https://newsletter.pragmaticengineer.com/p/test')).toBe(
      'https://newsletter.pragmaticengineer.com',
    );
    const parsed = parseActorInput({ publications: ['pragmaticengineer'] });
    expect(parsed.publications).toEqual(['https://pragmaticengineer.substack.com']);
  });
});

describe('substack-parser', () => {
  it('parses both array and { posts } archive shapes and filters by audience/keyword', () => {
    const posts = parseArchivePosts('https://demo.substack.com', {
      posts: [
        {
          id: 1,
          title: 'How AI Agents Work',
          slug: 'how-ai-agents-work',
          audience: 'everyone',
          reaction_count: 120,
          comment_count: 14,
          publishedBylines: [{ name: 'Alice' }],
        },
        {
          id: 2,
          title: 'Deep Dive Pricing',
          slug: 'deep-dive-pricing',
          audience: 'only_paid',
          reaction_count: 80,
          comment_count: 6,
        },
      ],
    });

    expect(posts).toHaveLength(2);
    expect(posts[0]?.url).toBe('https://demo.substack.com/p/how-ai-agents-work');
    expect(filterSubstackPosts(posts, { audience: 'only_paid' })).toHaveLength(1);
    expect(filterSubstackPosts(posts, { keyword: 'agents' })).toHaveLength(1);

    const stats = computePublicationStats('https://demo.substack.com', posts);
    expect(stats.totalReactions).toBe(200);
    expect(stats.paidCount).toBe(1);
  });

  it('parses RSS /feed XML fallback cleanly', () => {
    const rss = `<?xml version="1.0"?><rss xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
      <item>
        <title>RSS Post One</title>
        <link>https://demo.substack.com/p/rss-post-one</link>
        <guid>guid-1</guid>
        <dc:creator>Bob</dc:creator>
        <description><![CDATA[<p>Hello Substack RSS</p>]]></description>
      </item>
    </channel></rss>`;

    const posts = parseRssFeedPosts('https://demo.substack.com', rss);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.sourceFeed).toBe('rss_feed');
    expect(posts[0]?.reactionsCount).toBeNull();
    expect(posts[0]?.commentsCount).toBeNull();
    expect(posts[0]?.restacksCount).toBeNull();
    expect(posts[0]?.audience).toBe('unknown');
    expect(posts[0]?.authors).toEqual(['Bob']);
  });
});
