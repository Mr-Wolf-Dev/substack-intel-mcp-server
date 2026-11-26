export interface SubstackSource {
  fetchArchive(publicationUrl: string, sort: 'new' | 'top', limit: number): Promise<unknown | null>;
  fetchRssFeed(publicationUrl: string): Promise<string | null>;
}
