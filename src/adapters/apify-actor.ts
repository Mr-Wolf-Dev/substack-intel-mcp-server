import { Actor } from 'apify';
import {
  filterSubstackPosts,
  parseArchivePosts,
  parseRssFeedPosts,
} from '../domain/substack-parser.js';
import { parseActorInput, type SubstackPost } from '../domain/substack-schema.js';
import type { SubstackSource } from '../ports/substack-source.js';
import type { BillingMeter } from '../shared/billing-meter.js';

export type SubstackBillingEvent = 'post-extracted' | 'mcp-query';

export interface ExtractionDependencies {
  source: SubstackSource;
  billing: BillingMeter<SubstackBillingEvent>;
  pushData: (items: SubstackPost[]) => Promise<void>;
}

/**
 * Fetches posts for one Substack publication using `/api/v1/archive` with RSS `/feed` fallback.
 */
export async function fetchPublicationPosts(
  publicationUrl: string,
  source: SubstackSource,
  sort: 'new' | 'top',
  limit: number,
): Promise<SubstackPost[]> {
  const archive = await source.fetchArchive(publicationUrl, sort, limit);
  if (archive !== null) {
    const parsed = parseArchivePosts(publicationUrl, archive, limit);
    if (parsed.length > 0) return parsed;
  }

  const rss = await source.fetchRssFeed(publicationUrl);
  if (rss) {
    return parseRssFeedPosts(publicationUrl, rss, limit);
  }
  return [];
}

/**
 * Validates input, fetches and filters Substack posts, pushes to dataset, and charges PPE events.
 */
export async function runSubstackExtraction(
  rawInput: unknown,
  deps: ExtractionDependencies,
): Promise<SubstackPost[]> {
  const input = parseActorInput(rawInput);
  if (input.publications.length === 0) {
    return [];
  }

  const allPosts: SubstackPost[] = [];
  for (const pub of input.publications) {
    const posts = await fetchPublicationPosts(
      pub,
      deps.source,
      input.sort,
      input.maxPostsPerPublication,
    );
    const filtered = filterSubstackPosts(posts, {
      keyword: input.searchQuery,
      audience: input.audience,
    });
    allPosts.push(...filtered);
  }

  if (allPosts.length > 0) {
    await deps.pushData(allPosts);
    await deps.billing.charge('post-extracted', allPosts.length);
  }

  return allPosts;
}

/**
 * Runs the standard batch Apify Actor extraction mode.
 */
export async function runActorBatch(
  source: SubstackSource,
  billing: BillingMeter<SubstackBillingEvent>,
): Promise<void> {
  const input = await Actor.getInput();
  await runSubstackExtraction(input, {
    source,
    billing,
    pushData: async (items) => {
      await Actor.pushData(items);
    },
  });
}
