import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  runSubstackExtraction,
  type SubstackBillingEvent,
} from '../../src/adapters/apify-actor.js';
import { createSubstackMcpHttpServer } from '../../src/adapters/mcp-server.js';
import type { SubstackSource } from '../../src/ports/substack-source.js';
import type { BillingMeter } from '../../src/shared/billing-meter.js';

const fakeSource: SubstackSource = {
  async fetchArchive() {
    return {
      posts: [
        {
          id: 101,
          title: 'Scaling MCP Servers',
          slug: 'scaling-mcp-servers',
          audience: 'everyone',
          reaction_count: 45,
          comment_count: 5,
          post_date: '2026-11-25T10:00:00Z',
        },
      ],
    };
  },
  async fetchRssFeed() {
    return null;
  },
};

describe('Substack Actor & Streamable HTTP MCP Server', () => {
  const charges: Array<{ eventName: SubstackBillingEvent; count: number }> = [];
  const billing: BillingMeter<SubstackBillingEvent> = {
    async charge(eventName, count = 1) {
      charges.push({ eventName, count });
    },
  };

  let baseUrl = '';
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    const server = createSubstackMcpHttpServer({ source: fakeSource, billing });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
    closeServer = () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
  });

  afterAll(async () => {
    await closeServer();
  });

  it('runs batch Substack extraction and charges post-extracted', async () => {
    charges.length = 0;
    const pushed: unknown[] = [];

    const posts = await runSubstackExtraction(
      { publications: ['pragmaticengineer'] },
      { source: fakeSource, billing, pushData: async (items) => void pushed.push(...items) },
    );

    expect(posts).toHaveLength(1);
    expect(pushed).toHaveLength(1);
    expect(charges).toEqual([{ eventName: 'post-extracted', count: 1 }]);
  });

  it('serves /mcp/.well-known/glama.json and all 3 Substack MCP tools', async () => {
    charges.length = 0;
    delete process.env.GLAMA_CLAIM_TOKEN;
    const glamaMissing = await fetch(`${baseUrl}/mcp/.well-known/glama.json`);
    expect(glamaMissing.status).toBe(404);
    process.env.GLAMA_CLAIM_TOKEN = 'glama_claim_test';
    const glamaRes = await fetch(`${baseUrl}/mcp/.well-known/glama.json`);
    delete process.env.GLAMA_CLAIM_TOKEN;
    expect(glamaRes.status).toBe(200);
    expect(await glamaRes.json()).toMatchObject({ claim: 'glama_claim_test' });

    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`));
    await client.connect(transport);

    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual([
      'fetch_substack_posts',
      'search_substack_archive',
      'get_publication_stats',
    ]);

    const r1 = await client.callTool({
      name: 'fetch_substack_posts',
      arguments: { publication: 'pragmaticengineer' },
    });
    expect(JSON.parse((r1.content as Array<{ type: string; text: string }>)[0]?.text ?? '{}').count).toBe(1);

    const r2 = await client.callTool({
      name: 'search_substack_archive',
      arguments: { publications: ['pragmaticengineer'], keyword: 'MCP' },
    });
    expect(JSON.parse((r2.content as Array<{ type: string; text: string }>)[0]?.text ?? '{}').count).toBe(1);

    const r3 = await client.callTool({
      name: 'get_publication_stats',
      arguments: { publication: 'pragmaticengineer' },
    });
    expect(JSON.parse((r3.content as Array<{ type: string; text: string }>)[0]?.text ?? '{}').totalReactions).toBe(45);

    expect(charges).toEqual([
      { eventName: 'mcp-query', count: 1 },
      { eventName: 'mcp-query', count: 1 },
      { eventName: 'mcp-query', count: 1 },
    ]);

    await transport.close();
  });
});
