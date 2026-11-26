import type { Server } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { computePublicationStats, filterSubstackPosts } from '../domain/substack-parser.js';
import { normalizePublicationUrl } from '../domain/substack-schema.js';
import type { SubstackSource } from '../ports/substack-source.js';
import type { BillingMeter } from '../shared/billing-meter.js';
import { createMcpHttpServer } from '../shared/mcp-http-server.js';
import { fetchPublicationPosts, type SubstackBillingEvent } from './apify-actor.js';

export interface McpServerDependencies {
  source: SubstackSource;
  billing: BillingMeter<SubstackBillingEvent>;
}

export function createConfiguredMcpServer(deps: McpServerDependencies): McpServer {
  const server = new McpServer({
    name: 'substack-intel-mcp-server',
    version: '0.1.0',
  });

  server.registerTool(
    'fetch_substack_posts',
    {
      description:
        'Fetch latest or top Substack newsletter posts (with engagement metrics, authors, audience tier, and RSS fallback).',
      inputSchema: {
        publication: z
          .string()
          .min(1)
          .describe('Substack URL, custom domain, or slug (e.g. "newsletter.pragmaticengineer.com")'),
        sort: z.enum(['new', 'top']).optional().describe('Sort order (default "new")'),
        audience: z.enum(['all', 'everyone', 'only_paid']).optional().describe('Filter free vs paid posts'),
        limit: z.number().int().min(1).max(50).optional().describe('Max posts (default 20)'),
      },
    },
    async ({ publication, sort, audience, limit }) => {
      const pubUrl = normalizePublicationUrl(publication);
      const posts = await fetchPublicationPosts(pubUrl, deps.source, sort ?? 'new', limit ?? 20);
      const filtered = filterSubstackPosts(posts, { audience: audience ?? 'all' });
      await deps.billing.charge('mcp-query', 1);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ publicationUrl: pubUrl, count: filtered.length, posts: filtered }, null, 2),
          },
        ],
      };
    },
  );

  server.registerTool(
    'search_substack_archive',
    {
      description:
        'Search across one or more Substack publication archives by keyword (title, subtitle, preview text, author).',
      inputSchema: {
        publications: z.array(z.string().min(1)).min(1).max(10).describe('1-10 Substack URLs or slugs'),
        keyword: z.string().min(1).describe('Keyword to match'),
        limitPerPublication: z.number().int().min(1).max(50).optional().describe('Max posts scanned per publication'),
      },
    },
    async ({ publications, keyword, limitPerPublication }) => {
      const pubUrls = Array.from(new Set(publications.map(normalizePublicationUrl)));
      const matches = [];
      for (const pubUrl of pubUrls) {
        const posts = await fetchPublicationPosts(
          pubUrl,
          deps.source,
          'new',
          limitPerPublication ?? 30,
        );
        matches.push(...filterSubstackPosts(posts, { keyword }));
      }
      await deps.billing.charge('mcp-query', 1);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ keyword, count: matches.length, posts: matches }, null, 2),
          },
        ],
      };
    },
  );

  server.registerTool(
    'get_publication_stats',
    {
      description:
        'Compute engagement and free/paid post statistics for a Substack publication from its recent archive.',
      inputSchema: {
        publication: z.string().min(1).describe('Substack URL, custom domain, or slug'),
        sampleSize: z.number().int().min(1).max(50).optional().describe('Number of recent posts to sample (default 25)'),
      },
    },
    async ({ publication, sampleSize }) => {
      const pubUrl = normalizePublicationUrl(publication);
      const posts = await fetchPublicationPosts(pubUrl, deps.source, 'new', sampleSize ?? 25);
      const stats = computePublicationStats(pubUrl, posts);
      await deps.billing.charge('mcp-query', 1);

      return {
        content: [{ type: 'text', text: JSON.stringify(stats, null, 2) }],
      };
    },
  );

  return server;
}

/**
 * Creates a stateless Streamable HTTP MCP server compatible with Apify Standby mode.
 */
export function createSubstackMcpHttpServer(deps: McpServerDependencies): Server {
  return createMcpHttpServer({
    serviceName: 'substack-intel-mcp-server',
    createServer: () => createConfiguredMcpServer(deps),
  });
}
