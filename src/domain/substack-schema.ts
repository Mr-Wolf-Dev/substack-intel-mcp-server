import { z } from 'zod';

/**
 * Normalizes a Substack publication URL, custom domain, or bare subdomain slug into an origin URL.
 */
export function normalizePublicationUrl(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    throw new Error('Publication URL or slug cannot be empty.');
  }

  if (!trimmed.includes('.') && !/^https?:\/\//i.test(trimmed)) {
    const slug = trimmed.replace(/[^a-z0-9-]/g, '');
    if (!slug) throw new Error(`Invalid Substack publication: "${raw}"`);
    return `https://${slug}.substack.com`;
  }

  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withProto);
  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    throw new Error(`Invalid Substack publication: "${raw}"`);
  }
  return parsed.origin;
}

export const ActorInputSchema = z.object({
  publications: z
    .array(z.string().min(1))
    .default([])
    .transform((list) => Array.from(new Set(list.map(normalizePublicationUrl)))),
  sort: z.enum(['new', 'top']).default('new'),
  searchQuery: z.string().trim().optional(),
  audience: z.enum(['all', 'everyone', 'only_paid']).default('all'),
  maxPostsPerPublication: z.number().int().min(1).max(50).default(20),
});

export type ActorInput = z.infer<typeof ActorInputSchema>;

export function parseActorInput(raw: unknown): ActorInput {
  return ActorInputSchema.parse(raw ?? {});
}

export interface SubstackPost {
  postId: string;
  publicationUrl: string;
  title: string;
  subtitle: string | null;
  slug: string | null;
  url: string;
  type: string;
  audience: string;
  postDate: string | null;
  wordCount: number | null;
  reactionsCount: number | null;
  commentsCount: number | null;
  restacksCount: number | null;
  authors: string[];
  podcastDurationSeconds: number | null;
  coverImage: string | null;
  previewText: string | null;
  sourceFeed: 'archive_api' | 'rss_feed';
}

export interface SubstackPublicationStats {
  publicationUrl: string;
  postCount: number;
  freeCount: number;
  paidCount: number;
  totalReactions: number;
  totalComments: number;
  avgReactionsPerPost: number;
  latestPostDate: string | null;
}
