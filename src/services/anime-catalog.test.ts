import { expect, it, vi } from 'vitest';
import { animeSeries, ANIME_CATEGORIES } from './anime-catalog';
import { loadAnimeVerseSeries } from './animeverse';
import { loadZenkaiSeries } from './zenkai';
import { loadGogoanimeSeries } from './gogoanime';
import { loadHiAnimeSeries } from './hianime';
import { loadAnimeDexSeries } from './animedex';
import { animeArchiveInfo, animeArchiveUrl } from './anime-archive';

vi.mock('./animeverse', () => ({
  ANIMEVERSE: { id: 'bankai-animeverse', name: 'AnimeVerse', url: '' },
  loadAnimeVerseSeries: vi.fn(),
}));
vi.mock('./zenkai', () => ({
  loadZenkaiSeries: vi.fn(),
  zenkaiCategories: () => [{ id: 'zenkai:Action', name: 'Zenkai · Action' }],
}));
vi.mock('./gogoanime', () => ({
  loadGogoanimeSeries: vi.fn(),
  gogoanimeCategories: () => [{ id: 'gogo:Action', name: 'Gogoanime · Action' }],
}));
vi.mock('./hianime', () => ({
  loadHiAnimeSeries: vi.fn(),
  hianimeCategories: () => [{ id: 'hianime:Action', name: 'HiAnime · Action' }],
}));
vi.mock('./animedex', () => ({
  loadAnimeDexSeries: vi.fn(),
  animedexCategories: () => [{ id: 'dex:Action', name: 'AnimeDex · Action' }],
}));

it('contains categories for combined catalog without duplicates', () => {
  const ids = ANIME_CATEGORIES.map(c => c.id);
  const uniqueIds = Array.from(new Set(ids));
  expect(ids.length).toBe(uniqueIds.length);
  expect(ids).toContain('anime:Action');
});

it('fetches and aggregates items from all sources and deduplicates by normalized title', async () => {
  vi.mocked(loadAnimeVerseSeries).mockResolvedValueOnce([
    { accountId: 'bankai-animeverse', categoryId: 'bankai-animeverse:all', seriesId: 'naruto', name: 'Naruto', poster: '', rating: '' },
  ]);
  vi.mocked(loadZenkaiSeries).mockResolvedValueOnce([
    { accountId: 'bankai-animeverse', categoryId: 'zenkai:all', seriesId: 'zenkai:1', name: 'Naruto', poster: '', rating: '' },
  ]);
  vi.mocked(loadGogoanimeSeries).mockResolvedValueOnce([
    { accountId: 'bankai-animeverse', categoryId: 'gogo:all', seriesId: 'gogo:naruto', name: 'Naruto', poster: '', rating: '' },
  ]);
  vi.mocked(loadHiAnimeSeries).mockResolvedValueOnce([
    { accountId: 'bankai-animeverse', categoryId: 'hianime:all', seriesId: 'hianime:op', name: 'One Piece', poster: '', rating: '' },
  ]);
  vi.mocked(loadAnimeDexSeries).mockResolvedValueOnce([
    { accountId: 'bankai-animeverse', categoryId: 'dex:all', seriesId: 'dex:bleach', name: 'Bleach', poster: '', rating: '' },
  ]);

  const signal = new AbortController().signal;
  const items = await animeSeries('anime:all', signal, 'all');
  expect(items.slice(0, 3).map(i => i.name)).toEqual(['Naruto', 'One Piece', 'Bleach']);
  expect(items.slice(3).map(i => i.seriesId)).toEqual(
    (await animeSeries('anime:all', signal, 'archive')).map(i => i.seriesId),
  );
});

it('lists playable archive shorts without calling another provider', async () => {
  vi.clearAllMocks();
  const signal = new AbortController().signal;
  expect(await animeSeries('anime:latest', signal, 'archive')).toEqual([]);
  const titles = await animeSeries('anime:all', signal, 'archive');
  expect(titles).toHaveLength(2);
  expect(loadAnimeVerseSeries).not.toHaveBeenCalled();
  expect(loadZenkaiSeries).not.toHaveBeenCalled();
  expect(loadGogoanimeSeries).not.toHaveBeenCalled();
  expect(loadHiAnimeSeries).not.toHaveBeenCalled();
  expect(loadAnimeDexSeries).not.toHaveBeenCalled();
  for (const title of titles) {
    const episode = animeArchiveInfo(title.seriesId)?.episodesBySeason[1]?.[0];
    expect(episode?.id).toBe(title.seriesId);
    expect(animeArchiveUrl(title.seriesId)).toMatch(/^https:.*\.mp4$/);
  }
  expect(animeArchiveUrl('archive:unknown')).toBeUndefined();
});

it('filters by selected individual source', async () => {
  vi.mocked(loadGogoanimeSeries).mockResolvedValueOnce([
    { accountId: 'bankai-animeverse', categoryId: 'gogo:Action', seriesId: 'gogo:naruto', name: 'Naruto', poster: '', rating: '' },
  ]);
  const signal = new AbortController().signal;
  const items = await animeSeries('anime:Action', signal, 'gogoanime');
  expect(items.length).toBe(1);
  expect(items[0].seriesId).toBe('gogo:naruto');
});
