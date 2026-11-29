import type { SeriesCategory, SeriesItem } from '../types';
import { ANIMEVERSE, loadAnimeVerseSeries } from './animeverse';
import { loadZenkaiSeries, zenkaiCategories } from './zenkai';

export type AnimeSource = 'all' | 'animeverse' | 'zenkai';

export const ANIME_CATEGORIES: SeriesCategory[] = [
  { id: 'anime:latest', name: 'Latest' },
  { id: 'anime:popular', name: 'Popular' },
  { id: 'anime:completed', name: 'Completed' },
  { id: 'anime:suggestion', name: 'Recommended' },
  { id: 'anime:all', name: 'All Anime' },
  ...zenkaiCategories().map(category => {
    const genre = category.id.slice('zenkai:'.length);
    return { id: 'anime:' + genre, name: genre };
  }),
];

export async function animeSeries(
  categoryId: string,
  signal: AbortSignal,
  source: AnimeSource = 'all',
): Promise<SeriesItem[]> {
  const category = categoryId.replace(/^anime:/, '');
  const verseCategory = ['latest', 'popular', 'completed', 'suggestion', 'all'].includes(category);
  const [verse, zenkai] = await Promise.all([
    source === 'zenkai' || !verseCategory ? Promise.resolve([]) : loadAnimeVerseSeries(signal)
      .then(items => category === 'all' ? items
        : items.filter(item => item.categoryId === `${ANIMEVERSE.id}:${category}`))
      .catch(error => {
        if (signal.aborted) throw error;
        return [];
      }),
    source === 'animeverse' ? Promise.resolve([]) : loadZenkaiSeries(category, signal),
  ]);
  const items = new Map<string, SeriesItem>();
  for (const item of [...verse, ...zenkai]) {
    const key = item.name.toLowerCase().replace(/[^a-z0-9\u0080-\uffff]/g, '');
    if (key && !items.has(key)) items.set(key, { ...item, categoryId });
  }
  return Array.from(items.values());
}
