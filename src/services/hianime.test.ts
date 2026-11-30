import { expect, it, vi } from 'vitest';
import { hianimeCategories, hianimeSeriesInfo, isHiAnimeEpisode, loadHiAnimeSeries, resolveHiAnimeEpisode } from './hianime';
import { fetchWithTimeout } from '../utils/fetch-helper';

vi.mock('../utils/fetch-helper', () => ({ fetchWithTimeout: vi.fn() }));

it('loads categories and series list', async () => {
  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    results: [
      { id: 'one-piece-100', title: 'One Piece', image: 'https://img.example/op.jpg', sub: 1000 },
    ],
  })));
  const signal = new AbortController().signal;
  const categories = hianimeCategories();
  expect(categories.length).toBeGreaterThan(0);
  const series = await loadHiAnimeSeries('hianime:Action', signal);
  expect(series.length).toBe(1);
  expect(series[0].seriesId).toBe('hianime:one-piece-100');
  expect(series[0].name).toBe('One Piece');
});

it('loads series episode info', async () => {
  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    id: 'one-piece-100',
    title: 'One Piece',
    episodes: [
      { id: 'ep-1$sub', number: 1, title: 'I am Luffy' },
    ],
  })));
  const signal = new AbortController().signal;
  const info = await hianimeSeriesInfo({
    accountId: 'bankai-animeverse',
    categoryId: 'hianime:Action',
    seriesId: 'hianime:one-piece-100',
    episodeCount: 0,
    name: 'One Piece',
    poster: '',
    rating: '',
  }, signal);
  expect(info?.episodesBySeason[1].length).toBe(1);
  expect(info?.episodesBySeason[1][0].id).toBe('hianime:ep-1$sub');
});

it('resolves stream URL and checks episode identity', async () => {
  expect(isHiAnimeEpisode('hianime:ep-1$sub')).toBe(true);
  expect(isHiAnimeEpisode('invalid')).toBe(false);

  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    sources: [
      { url: 'https://media.example/hianime.m3u8', quality: 'auto' },
    ],
  })));
  const signal = new AbortController().signal;
  const url = await resolveHiAnimeEpisode('hianime:ep-1$sub', signal);
  expect(url).toBe('https://media.example/hianime.m3u8');
});
