import type { SeriesCategory, SeriesItem } from '../types';
import { ANIMEVERSE, loadAnimeVerseSeries } from './animeverse';
import { loadZenkaiSeries, zenkaiCategories } from './zenkai';
import { gogoanimeCategories, loadGogoanimeSeries } from './gogoanime';
import { hianimeCategories, loadHiAnimeSeries } from './hianime';
import { animedexCategories, loadAnimeDexSeries } from './animedex';
import { animeArchiveSeries } from './anime-archive';

export type AnimeSource = 'all' | 'animeverse' | 'zenkai' | 'gogoanime' | 'hianime' | 'animedex' | 'archive';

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
  ...gogoanimeCategories().map(category => {
    const genre = category.id.slice('gogo:'.length);
    return { id: 'anime:' + genre, name: genre };
  }),
  ...hianimeCategories().map(category => {
    const genre = category.id.slice('hianime:'.length);
    return { id: 'anime:' + genre, name: genre };
  }),
  ...animedexCategories().map(category => {
    const genre = category.id.slice('dex:'.length);
    return { id: 'anime:' + genre, name: genre };
  }),
].filter((item, index, list) => list.findIndex(entry => entry.id === item.id) === index);

export async function animeSeries(
  categoryId: string,
  signal: AbortSignal,
  source: AnimeSource = 'all',
): Promise<SeriesItem[]> {
  const category = categoryId.replace(/^anime:/, '');
  if (source === 'archive') return category === 'all' ? animeArchiveSeries(categoryId) : [];
  const verseCategory = ['latest', 'popular', 'completed', 'suggestion', 'all'].includes(category);

  const fetchers: Promise<SeriesItem[]>[] = [];

  if (source === 'all' || source === 'animeverse') {
    if (verseCategory) {
      fetchers.push(
        loadAnimeVerseSeries(signal)
          .then(items => category === 'all' ? items
            : items.filter(item => item.categoryId === `${ANIMEVERSE.id}:${category}`))
          .catch(error => {
            if (signal.aborted) throw error;
            return [];
          }),
      );
    }
  }

  if (source === 'all' || source === 'zenkai') {
    fetchers.push(
      loadZenkaiSeries(category, signal).catch(error => {
        if (signal.aborted) throw error;
        return [];
      }),
    );
  }

  if (source === 'all' || source === 'gogoanime') {
    fetchers.push(
      loadGogoanimeSeries(category, signal).catch(error => {
        if (signal.aborted) throw error;
        return [];
      }),
    );
  }

  if (source === 'all' || source === 'hianime') {
    fetchers.push(
      loadHiAnimeSeries(category, signal).catch(error => {
        if (signal.aborted) throw error;
        return [];
      }),
    );
  }

  if (source === 'all' || source === 'animedex') {
    fetchers.push(
      loadAnimeDexSeries(category, signal).catch(error => {
        if (signal.aborted) throw error;
        return [];
      }),
    );
  }

  if (source === 'all' && category === 'all') {
    fetchers.push(Promise.resolve(animeArchiveSeries(categoryId)));
  }

  const results = await Promise.all(fetchers);
  const items = new Map<string, SeriesItem>();
  for (const list of results) {
    for (const item of list) {
      const key = item.name.toLowerCase().replace(/[^a-z0-9\u0080-\uffff]/g, '');
      if (key && !items.has(key)) items.set(key, { ...item, categoryId });
    }
  }
  return Array.from(items.values());
}
