import { expect, it, vi } from 'vitest';
import { gogoanimeCategories, gogoanimeSeriesInfo, isGogoanimeEpisode, loadGogoanimeSeries, resolveGogoanimeEpisode } from './gogoanime';
import { fetchWithTimeout } from '../utils/fetch-helper';

vi.mock('../utils/fetch-helper', () => ({ fetchWithTimeout: vi.fn() }));

it('loads categories and series list', async () => {
  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    results: [
      { id: 'naruto', title: 'Naruto', image: 'https://img.example/naruto.jpg', releaseDate: '2002' },
    ],
  })));
  const signal = new AbortController().signal;
  const categories = gogoanimeCategories();
  expect(categories.length).toBeGreaterThan(0);
  const series = await loadGogoanimeSeries('gogo:Action', signal);
  expect(series.length).toBe(1);
  expect(series[0].seriesId).toBe('gogo:naruto');
  expect(series[0].name).toBe('Naruto');
});

it('loads series episode info', async () => {
  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    id: 'naruto',
    title: 'Naruto',
    episodes: [
      { id: 'naruto-episode-1', number: 1 },
      { id: 'naruto-episode-2', number: 2 },
    ],
  })));
  const signal = new AbortController().signal;
  const info = await gogoanimeSeriesInfo({
    accountId: 'bankai-animeverse',
    categoryId: 'gogo:Action',
    seriesId: 'gogo:naruto',
    episodeCount: 0,
    name: 'Naruto',
    poster: '',
    rating: '',
  }, signal);
  expect(info?.episodesBySeason[1].length).toBe(2);
  expect(info?.episodesBySeason[1][0].id).toBe('gogo:naruto-episode-1');
});

it('resolves stream URL and checks episode identity', async () => {
  expect(isGogoanimeEpisode('gogo:naruto-episode-1')).toBe(true);
  expect(isGogoanimeEpisode('zenkai:42/1')).toBe(false);

  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    sources: [
      { url: 'https://media.example/stream.m3u8', quality: 'default' },
    ],
  })));
  const signal = new AbortController().signal;
  const url = await resolveGogoanimeEpisode('gogo:naruto-episode-1', signal);
  expect(url).toBe('https://media.example/stream.m3u8');
});
