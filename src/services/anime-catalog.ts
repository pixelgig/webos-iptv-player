import type { SeriesCategory, SeriesItem } from '../types';
import { ANIMEVERSE, loadAnimeVerseSeries } from './animeverse';
import { loadZenkaiSeries, zenkaiCategories } from './zenkai';

export type AnimeSource = 'bankai' | 'animeverse';

export const ANIME_CATEGORIES: SeriesCategory[] = [
  { id: 'anime:latest', name: 'Latest' },
  { id: 'anime:popular', name: 'Popular' },
  { id: 'anime:completed', name: 'Completed' },
  { id: 'anime:suggestion', name: 'Recommended' },
  { id: 'anime:all', name: 'All Anime' },
  ...zenkaiCategories().map(category => {
    const genre = category.id.replace(/^(bankai|zenkai):/, '');
    return { id: 'anime:' + genre, name: genre };
  }),
];

export async function animeSeries(
  categoryId: string,
  signal: AbortSignal,
  source: AnimeSource = 'bankai',
): Promise<SeriesItem[]> {
  const category = categoryId.replace(/^anime:/, '');
  const verseCategory = ['latest', 'popular', 'completed', 'suggestion', 'all'].includes(category);
  const [verse, bankaiItems] = await Promise.all([
    verseCategory ? loadAnimeVerseSeries(signal)
      .then(items => category === 'all' ? items
        : items.filter(item => item.categoryId === `${ANIMEVERSE.id}:${category}`))
      .catch(error => {
        if (signal.aborted) throw error;
        return [];
      }) : Promise.resolve([]),
    source === 'animeverse' ? Promise.resolve([]) : loadZenkaiSeries(category, signal, 'bankai'),
  ]);
  const items = new Map<string, SeriesItem>();
  // AnimeVerse comes first so titles hosted there play directly without using Worker quota.
  for (const item of [...verse, ...bankaiItems]) {
    const key = item.name.toLowerCase().replace(/[^a-z0-9\u0080-\uffff]/g, '');
    if (key && !items.has(key)) {
      items.set(key, { ...item, categoryId });
    } else if (key) {
      const existing = items.get(key)!;
      items.set(key, {
        ...existing,
        poster: existing.poster || item.poster,
        backdrop: existing.backdrop || item.backdrop,
        genre: existing.genre || item.genre,
        rating: existing.rating || item.rating,
        year: existing.year ?? item.year,
      });
    }
  }
  return Array.from(items.values());
}
