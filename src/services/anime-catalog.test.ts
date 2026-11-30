import { expect, it, vi } from 'vitest';
import { animeSeries, ANIME_CATEGORIES } from './anime-catalog';
import { loadAnimeVerseSeries } from './animeverse';
import { loadZenkaiSeries } from './zenkai';

vi.mock('./animeverse', () => ({
  ANIMEVERSE: { id: 'bankai-animeverse', name: 'AnimeVerse', url: '' },
  loadAnimeVerseSeries: vi.fn(),
}));
vi.mock('./zenkai', () => ({
  loadZenkaiSeries: vi.fn(),
  zenkaiCategories: () => [{ id: 'bankai:Action', name: 'Bankai · Action' }],
}));

it('contains categories for combined catalog without duplicates', () => {
  const ids = ANIME_CATEGORIES.map(c => c.id);
  const uniqueIds = Array.from(new Set(ids));
  expect(ids.length).toBe(uniqueIds.length);
  expect(ids).toContain('anime:Action');
});

it('defaults to Bankai, prefers AnimeVerse direct playback, and fills missing artwork from Bankai metadata', async () => {
  vi.mocked(loadAnimeVerseSeries).mockResolvedValueOnce([
    { accountId: 'bankai-animeverse', categoryId: 'bankai-animeverse:all', seriesId: 'naruto', name: 'Naruto', poster: '', rating: '' },
  ]);
  vi.mocked(loadZenkaiSeries).mockResolvedValueOnce([
    {
      accountId: 'bankai-animeverse', categoryId: 'bankai:all', seriesId: 'bankai:1',
      name: 'Naruto', poster: 'https://cdn.example/naruto.jpg', backdrop: 'https://cdn.example/naruto-bg.jpg',
      genre: 'Action', rating: '8.2', year: 2002,
    },
    {
      accountId: 'bankai-animeverse', categoryId: 'bankai:all', seriesId: 'bankai:195604',
      name: 'Black Clover Season 2', poster: 'https://cdn.example/bc2.jpg', rating: '8.5',
    },
  ]);

  const signal = new AbortController().signal;
  const items = await animeSeries('anime:all', signal);
  expect(loadZenkaiSeries).toHaveBeenLastCalledWith('all', signal, 'bankai');
  expect(items.map(i => i.seriesId)).toEqual(['naruto', 'bankai:195604']);
  expect(items[0]).toMatchObject({
    poster: 'https://cdn.example/naruto.jpg',
    backdrop: 'https://cdn.example/naruto-bg.jpg',
    genre: 'Action',
    rating: '8.2',
    year: 2002,
  });
});

it('filters by AnimeVerse when selected individually', async () => {
  vi.mocked(loadZenkaiSeries).mockClear();
  vi.mocked(loadAnimeVerseSeries).mockResolvedValueOnce([
    { accountId: 'bankai-animeverse', categoryId: 'bankai-animeverse:latest', seriesId: 'naruto', name: 'Naruto', poster: 'https://cdn.example/n.jpg', rating: '' },
  ]);
  const signal = new AbortController().signal;
  const verseItems = await animeSeries('anime:latest', signal, 'animeverse');
  expect(verseItems.map(i => i.seriesId)).toEqual(['naruto']);
  expect(loadZenkaiSeries).not.toHaveBeenCalled();
});
