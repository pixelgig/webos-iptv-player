import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAnimeVerseInfo, loadAnimeVerseSeries, resolveAnimeVerseEpisode } from './animeverse';
import { fetchWithTimeout } from '../utils/fetch-helper';

vi.mock('../utils/fetch-helper', () => ({ fetchWithTimeout: vi.fn() }));

const fetchMock = vi.mocked(fetchWithTimeout);
const signal = new AbortController().signal;
const first = 'https://media.example/one.mp4?code=sample';
const second = 'https://media.example/two.mp4';

function respond(values: Record<string, unknown>): void {
  fetchMock.mockImplementation(async url => {
    const path = new URL(url).pathname;
    if (Object.prototype.hasOwnProperty.call(values, path)) {
      return new Response(JSON.stringify(values[path]));
    }
    throw new Error('Unavailable');
  });
}

describe('AnimeVerse', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('uses the site slug and excludes movie entries from Series', async () => {
    respond({ '/all_anime.json': {
      "Alpha: Beta's Story": { category: 'latest' },
      Charlie: { category: 'movies' },
    } });
    const items = await loadAnimeVerseSeries(signal);
    expect(items.map(item => item.seriesId)).toEqual(['alpha-betas-story']);
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String),
      expect.objectContaining({ credentials: 'omit', signal }), 8000);
  });

  it('unions sparse seasons and episodes across available sources', async () => {
    respond({
      '/server2_links/alpha.json': {
        S2: { E3: { '720p': { link: first } } },
        S1: { E4: { '720p': { link: 'https://media.example/embed/1' } } },
      },
      '/anime_links/alpha.json': {
        S2: { E3: { '720p': second }, E9: { '480p': second } },
      },
    });
    const info = await loadAnimeVerseInfo('alpha', signal);
    expect(info.seasons).toEqual([2]);
    expect(info.episodesBySeason[2].map(item => item.id)).toEqual(['alpha/S2/E3', 'alpha/S2/E9']);
  });

  it('resolves on demand in server order and skips the previously failed URL', async () => {
    respond({
      '/server2_links/alpha/S1/E1.json': { '720p': { link: first }, '480p': 'https://media.example/low.mp4' },
      '/anime_links/alpha/S1/E1.json': { '480p': second },
      '/server3/alpha/S1/E1.json': null,
    });
    await expect(resolveAnimeVerseEpisode('alpha/S1/E1', signal)).resolves.toBe(first);
    await expect(resolveAnimeVerseEpisode('alpha/S1/E1', signal, first)).resolves.toBe(second);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });
});
