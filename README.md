# Substack Newsletter Archive, Posts & RSS Intel + MCP

[![Glama MCP Server](https://glama.ai/mcp/servers/Mr-Wolf-Dev/substack-intel-mcp-server/badges/score.svg)](https://glama.ai/mcp/servers/Mr-Wolf-Dev/substack-intel-mcp-server)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-mr-wolf-dev-substack-intel-mcp-server-14f23bdc/badge.svg)](https://www.tensorblock.co/mcp/servers/github-mr-wolf-dev-substack-intel-mcp-server-14f23bdc)


Extract **Substack newsletter posts** with **authors, likes (reactions), comments, restacks, word count, free/paid audience tier** and podcast duration from any publication: `name.substack.com`, a custom domain or just the slug. One normalized record per post, ready for spreadsheets, dashboards and AI agents.

It is a **keyless, HTTP-only Apify Actor** (no login, no headless browser, < 512 MB RAM) and a **Standby MCP Server** (Streamable HTTP, plus stdio for local use) for Claude Desktop, Cursor and other MCP clients.

- **Apify Store:** `https://apify.com/mr.wolf/substack-intel-mcp-server`
- **Standby MCP endpoint:** `https://mr-wolf-1--substack-intel-mcp-server.apify.actor/mcp`
- **Source code:** `https://github.com/Mr-Wolf-Dev/substack-intel-mcp-server`

---

## What you get

- **Newest or top posts** from Substack's public archive API (`/api/v1/archive`), up to 50 per publication, read in pages of 25.
- **Engagement metrics:** `reactionsCount`, `commentsCount`, `restacksCount`, plus `wordCount` and `podcastDurationSeconds`.
- **Audience tier:** `everyone` (free) or `only_paid`, with a filter to keep only free or only paid posts.
- **Keyword filter** over title, subtitle, preview text and author names.
- **RSS fallback:** if the archive API fails, the publication's `/feed` is read instead. Those items have `sourceFeed: "rss_feed"`, `audience: "unknown"` and `null` engagement metrics, so you always know where a number came from.
- **Custom domains and slugs:** `newsletter.pragmaticengineer.com`, `https://example.substack.com/p/some-post` and `example` all resolve to the publication origin.

## Popular use cases

- **Newsletter and creator research:** find which posts of a publication get the most likes, comments and restacks.
- **Sponsorship and partnership scouting:** compare engagement and free/paid mix across several newsletters before reaching out.
- **Content monitoring:** schedule a daily run to collect new posts of the newsletters you follow into a sheet or database.
- **AI agents:** let Claude or Cursor fetch recent posts, search archives by keyword or summarize a publication's engagement through MCP.

---

## How to use

### As an Apify Actor (batch)

1. Enter one or more publications (URL, custom domain or slug).
2. Pick the sort order (`new` or `top`), an optional keyword and the audience tier.
3. Run it. Each post becomes one dataset record; export it as JSON, CSV or Excel, or read it from n8n, Make or the Apify API.

Latest 20 posts of two newsletters:

```json
{
  "publications": ["newsletter.pragmaticengineer.com", "https://www.lennysnewsletter.com"],
  "sort": "new",
  "maxPostsPerPublication": 20
}
```

Top paid posts mentioning "hiring":

```json
{
  "publications": ["newsletter.pragmaticengineer.com"],
  "sort": "top",
  "searchQuery": "hiring",
  "audience": "only_paid",
  "maxPostsPerPublication": 50
}
```

### As an MCP server (Standby)

```json
{
  "mcpServers": {
    "substack-intel": {
      "url": "https://mr-wolf-1--substack-intel-mcp-server.apify.actor/mcp",
      "headers": { "Authorization": "Bearer YOUR_APIFY_API_TOKEN" }
    }
  }
}
```

Exposed MCP tools:

- `fetch_substack_posts(publication, sort, audience, limit)`: newest or top posts of one publication (up to 50).
- `search_substack_archive(publications, keyword, limitPerPublication)`: keyword search over the recent posts of 1 to 10 publications (30 posts scanned per publication by default, up to 50).
- `get_publication_stats(publication, sampleSize)`: post count, free vs paid count, total and average reactions, total comments and latest post date from the recent archive (25 posts by default, up to 50).

Claude Desktop (via `mcp-remote`) and Cursor snippets are in [`docs/integrations/mcp-clients.md`](./docs/integrations/mcp-clients.md). For local development the same tools are available over stdio: `node dist/main.js --stdio`.

---

## Input parameters

| Field                    | Type       | Description                                                                                     | Default                                |
| ------------------------ | ---------- | ----------------------------------------------------------------------------------------------- | -------------------------------------- |
| `publications`           | `string[]` | Substack URLs, custom domains or slugs. Duplicates are removed. An empty list produces no data. | `["newsletter.pragmaticengineer.com"]` |
| `sort`                   | `string`   | `new` (newest first) or `top` (Substack's top posts).                                           | `new`                                  |
| `searchQuery`            | `string`   | Optional keyword, matched case-insensitively in title, subtitle, preview text and authors.      | —                                      |
| `audience`               | `string`   | `all`, `everyone` (free posts only) or `only_paid` (paid posts only).                           | `all`                                  |
| `maxPostsPerPublication` | `integer`  | Posts read per publication before filtering (`1`–`50`).                                         | `20`                                   |

---

## Output

One record per post. Example (real run):

```json
{
  "postId": "226374821",
  "publicationUrl": "https://newsletter.pragmaticengineer.com",
  "title": "The Pragmatic Engineer Essay Challenge: Category Winners (Part 1)",
  "subtitle": "How is AI changing the way we build software? Excerpts from three category winners of our recent essay contest, with links to 40 more by software engineers and experts",
  "slug": "the-pragmatic-engineer-essay-challenge",
  "url": "https://newsletter.pragmaticengineer.com/p/the-pragmatic-engineer-essay-challenge",
  "type": "newsletter",
  "audience": "everyone",
  "postDate": "2026-11-24T19:16:38.303Z",
  "wordCount": 6419,
  "reactionsCount": 73,
  "commentsCount": 1,
  "restacksCount": 4,
  "authors": ["Gergely Orosz", "Jessica Salmon", "Ivan Klaric"],
  "podcastDurationSeconds": null,
  "coverImage": "https://substack-post-media.s3.amazonaws.com/public/images/710bc15b-efad-4643-bb7d-fd4748f219ff_1672x941.png",
  "previewText": null,
  "sourceFeed": "archive_api"
}
```

### Fields

| Field                                              | Description                                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `postId`                                           | Substack post ID (on the RSS fallback: the item GUID).                                                 |
| `publicationUrl`                                   | Publication origin URL.                                                                                |
| `title`, `subtitle`, `slug`, `url`                 | Post title, subtitle, URL slug and canonical URL.                                                      |
| `type`                                             | Post type as reported by Substack, e.g. `newsletter`, `podcast`, `thread`.                             |
| `audience`                                         | `everyone`, `only_paid` (as reported by Substack) or `unknown` on the RSS fallback.                    |
| `postDate`                                         | Publication date: ISO 8601 from the archive API, the RSS `pubDate` text on the fallback.               |
| `wordCount`                                        | Word count reported by Substack, `null` when missing.                                                  |
| `reactionsCount`, `commentsCount`, `restacksCount` | Likes, comments and restacks. `null` on the RSS fallback.                                              |
| `authors`                                          | Author names from the post bylines.                                                                    |
| `podcastDurationSeconds`                           | Audio length for podcast posts, otherwise `null`.                                                      |
| `coverImage`, `previewText`                        | Cover image URL and the truncated body text Substack exposes (max 300 characters on the RSS fallback). |
| `sourceFeed`                                       | `archive_api` (full metrics) or `rss_feed` (fallback).                                                 |

The **Overview** tab of the dataset shows title, audience, date, reactions, comments and URL.

---

## Pricing (Pay-Per-Event)

| Event               | When it is charged                                                    | FREE tier price | BRONZE   | SILVER   | GOLD and above |
| ------------------- | --------------------------------------------------------------------- | --------------- | -------- | -------- | -------------- |
| `apify-actor-start` | Once per run, one event per GB of memory (minimum one).               | $0.00005        | $0.00005 | $0.00005 | $0.00005       |
| `post-extracted`    | Once per post written to the dataset in a batch run (after filters).  | $0.002          | $0.0018  | $0.0016  | $0.0014        |
| `mcp-query`         | Once per MCP tool call in Standby mode, whatever the number of posts. | $0.005          | $0.0045  | $0.004   | $0.0035        |

Higher Apify plans get the store discount automatically: 10% on BRONZE, 20% on SILVER, 30% on GOLD, PLATINUM and DIAMOND.

Posts removed by `searchQuery` or `audience` are not charged. Example on the FREE tier: 2 publications × 20 posts = 40 × $0.002 = **$0.08** (plus the start event).

---

## FAQ

**Do I need a Substack account, cookies or an API key?**
No. The Actor reads the same public archive JSON and RSS feed that Substack serves to any visitor.

**Can it read the full text of paid posts?**
No. It never logs in, so paywalled content is not available. You get the metadata, engagement metrics and the preview text Substack makes public.

**Why are `reactionsCount` and `commentsCount` `null` for some posts?**
Those posts came from the RSS fallback (`sourceFeed: "rss_feed"`), used when the archive API fails. RSS has no engagement data.

**Does `searchQuery` search the whole archive?**
No. It filters the posts already read, which are at most 50 per publication (`maxPostsPerPublication`), with a plain case-insensitive substring match (`ai` also matches "said"). Use `sort: "top"` or a higher limit to widen the sample.

**Does it work with custom domains?**
Yes, as long as the custom domain serves Substack's `/api/v1/archive` or `/feed` endpoints.

---

## Limitations

- **Up to 50 posts per publication** per run or tool call. Older posts beyond that are not read.
- **Filters run after fetching:** keyword and audience filters only see the posts read, so a filtered run can return fewer posts than `maxPostsPerPublication`.
- **RSS fallback is reduced:** no reactions, comments, restacks, word count, cover image or audience tier, `postDate` keeps the RSS date format, and the `everyone`/`only_paid` filter drops fallback posts because their audience is `unknown`.
- **No full post body:** only Substack's truncated preview text is returned.
- **Sequential, no proxies:** publications are read one after another with a 15-second timeout per request. A publication whose archive and feed both fail returns no posts and does not stop the run.
- This Actor is an independent tool, not affiliated with or endorsed by Substack. Respect authors' rights when you republish content.

---

## Automation integrations (n8n & Make)

- **n8n workflow template:** [`docs/integrations/n8n-workflow.json`](./docs/integrations/n8n-workflow.json)
- **Make.com scenario blueprint:** [`docs/integrations/make-scenario.json`](./docs/integrations/make-scenario.json)

## Quick REST API call

```bash
curl -X POST "https://api.apify.com/v2/acts/mr.wolf~substack-intel-mcp-server/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"publications": ["newsletter.pragmaticengineer.com"], "maxPostsPerPublication": 10}'
```

## Local development

```bash
npm run typecheck && npm run lint && npm test && npm run build
apify run --purge
```

## Related HTTP-Only MCP Actors by Mr. Wolf

All Actors run HTTP-only (< 512 MB RAM, zero headless browsers) with Pay-Per-Event pricing and Streamable HTTP / Stdio MCP support:

| Actor                                          | Use Case                                                                 | Apify Store                                                                 | Source                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| **Technical SEO Audit, Sitemap & Headers**     | SERP pixel widths, Flesch readability, JSON-LD, robots.txt & score 0-100 | [Apify Store](https://apify.com/mr.wolf/seo-audit-mcp-server)               | [GitHub](https://github.com/Mr-Wolf-Dev/seo-audit-mcp-server)               |
| **WooCommerce Store Intel & Catalog API**      | WordPress themes, 25+ plugins & pixels, payments & Store API pricing     | [Apify Store](https://apify.com/mr.wolf/woocommerce-store-intel-mcp-server) | [GitHub](https://github.com/Mr-Wolf-Dev/woocommerce-store-intel-mcp-server) |
| **Shopify Store Intel, Apps & Catalog**        | Themes, 28+ apps & pixels, BNPL payments, /products.json                 | [Apify Store](https://apify.com/mr.wolf/shopify-store-intel-mcp-server)     | [GitHub](https://github.com/Mr-Wolf-Dev/shopify-store-intel-mcp-server)     |
| **EU VAT Validator (VIES) & GLEIF LEI Lookup** | GLEIF LEI parent trees, EU VIES VAT, French SIRENE                       | [Apify Store](https://apify.com/mr.wolf/global-kyb-entity-mcp-server)       | [GitHub](https://github.com/Mr-Wolf-Dev/global-kyb-entity-mcp-server)       |
| **FDA Recalls, 510(k) & Clinical Trials**      | openFDA recalls, 510(k) clearances, ClinicalTrials.gov v2                | [Apify Store](https://apify.com/mr.wolf/pharma-regulatory-mcp-server)       | [GitHub](https://github.com/Mr-Wolf-Dev/pharma-regulatory-mcp-server)       |
| **SEC EDGAR Filings & XBRL Financials**        | 10-K, 10-Q, 8-K, Form 4 & US-GAAP XBRL metrics                           | [Apify Store](https://apify.com/mr.wolf/sec-edgar-mcp-server)               | [GitHub](https://github.com/Mr-Wolf-Dev/sec-edgar-mcp-server)               |
| **Tech & Startup Jobs (4 ATS APIs)**           | Greenhouse, Lever, Ashby, SmartRecruiters + hiring signals               | [Apify Store](https://apify.com/mr.wolf/ats-jobs-mcp-server)                | [GitHub](https://github.com/Mr-Wolf-Dev/ats-jobs-mcp-server)                |
| **B2B Domain Intel & Email Verifier**          | DNS/MX/SPF/DMARC deliverability, tech stack & contacts                   | [Apify Store](https://apify.com/mr.wolf/domain-intel-mcp-server)            | [GitHub](https://github.com/Mr-Wolf-Dev/domain-intel-mcp-server)            |
| **EU Public Tenders & Grants (TED Europa)**    | European procurement notices by CPV, country & budget                    | [Apify Store](https://apify.com/mr.wolf/eu-tenders-mcp-server)              | [GitHub](https://github.com/Mr-Wolf-Dev/eu-tenders-mcp-server)              |
| **SAM.gov US Federal Contracts**               | Keyless US federal RFPs, NAICS & contracting officers                    | [Apify Store](https://apify.com/mr.wolf/us-sam-tenders-mcp-server)          | [GitHub](https://github.com/Mr-Wolf-Dev/us-sam-tenders-mcp-server)          |
