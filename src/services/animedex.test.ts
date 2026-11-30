import { expect, it, vi } from 'vitest';
import { animedexCategories, animedexSeriesInfo, isAnimeDexEpisode, loadAnimeDexSeries, resolveAnimeDexEpisode } from './animedex';
import { fetchWithTimeout } from '../utils/fetch-helper';

vi.mock('../utils/fetch-helper', () => ({ fetchWithTimeout: vi.fn() }));

it('loads categories and series list', async () => {
  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    results: [
      { id: 'bleach-thousand-year-blood-war', title: 'Bleach TYBW', image: 'https://img.example/bleach.jpg' },
    ],
  })));
  const signal = new AbortController().signal;
  const categories = animedexCategories();
  expect(categories.length).toBeGreaterThan(0);
  const series = await loadAnimeDexSeries('dex:Action', signal);
  expect(series.length).toBe(1);
  expect(series[0].seriesId).toBe('dex:bleach-thousand-year-blood-war');
  expect(series[0].name).toBe('Bleach TYBW');
});

it('loads series episode info', async () => {
  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    title: 'Bleach TYBW',
    episodes: [
      { id: 'bleach-tybw-episode-1', title: 'The Blood Warfare' },
    ],
  })));
  const signal = new AbortController().signal;
  const info = await animedexSeriesInfo({
    accountId: 'bankai-animeverse',
    categoryId: 'dex:Action',
    seriesId: 'dex:bleach-thousand-year-blood-war',
    episodeCount: 0,
    name: 'Bleach TYBW',
    poster: '',
    rating: '',
  }, signal);
  expect(info?.episodesBySeason[1].length).toBe(1);
  expect(info?.episodesBySeason[1][0].id).toBe('dex:bleach-tybw-episode-1');
});

it('resolves stream URL and checks episode identity', async () => {
  expect(isAnimeDexEpisode('dex:bleach-tybw-episode-1')).toBe(true);
  expect(isAnimeDexEpisode('gogo:naruto')).toBe(false);

  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    url: 'https://media.example/animedex.m3u8',
  })));
  const signal = new AbortController().signal;
  const url = await resolveAnimeDexEpisode('dex:bleach-tybw-episode-1', signal);
  expect(url).toBe('https://media.example/animedex.m3u8');
});
