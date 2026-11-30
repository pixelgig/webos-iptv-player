import { expect, it, vi } from 'vitest';
import {
  enrichAnimeMetadata,
  isWorkerAnimeSeries,
  loadZenkaiSeries,
  resolveWorkerAnimeStream,
  resolveZenkaiEpisode,
  WORKER_ORIGIN,
  workerSourceLabel,
  zenkaiSeriesInfo,
} from './zenkai';
import { fetchWithTimeout } from '../utils/fetch-helper';

vi.mock('../utils/fetch-helper', () => ({ fetchWithTimeout: vi.fn() }));

it('loads rich metadata and lists only aired episodes with thumbnails and plot', async () => {
  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    data: { Page: { media: [
      {
        id: 42,
        title: { english: 'Alpha' },
        description: 'Line 1.<br>Line 2.',
        genres: ['Action', 'Drama'],
        duration: 24,
        coverImage: { extraLarge: 'https://cdn.example/alpha-xl.jpg' },
        bannerImage: 'https://cdn.example/alpha-banner.jpg',
        averageScore: 84,
        episodes: 12,
        status: 'RELEASING',
        nextAiringEpisode: { episode: 3 },
        seasonYear: 2025,
      },
      { id: 43, title: { english: 'Bravo' }, status: 'NOT_YET_RELEASED' },
    ] } },
  })));
  const signal = new AbortController().signal;
  const items = await loadZenkaiSeries('bankai:Drama', signal, 'bankai');
  expect(items.map(item => item.seriesId)).toEqual(['bankai:42']);
  expect(items[0]).toMatchObject({
    poster: 'https://cdn.example/alpha-xl.jpg',
    backdrop: 'https://cdn.example/alpha-banner.jpg',
    genre: 'Action, Drama',
    rating: '8.4',
    year: 2025,
  });
  expect(fetchWithTimeout).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    credentials: 'omit', signal,
  }), 6500);
  const info = await zenkaiSeriesInfo(items[0], signal);
  expect(info?.plot).toBe('Line 1.\nLine 2.');
  expect(info?.poster).toBe('https://cdn.example/alpha-xl.jpg');
  expect(info?.backdrop).toBe('https://cdn.example/alpha-banner.jpg');
  expect(info?.episodesBySeason[1].map(episode => episode.id)).toEqual(['bankai:42/1', 'bankai:42/2']);
  expect(info?.episodesBySeason[1][0].poster).toBe('https://cdn.example/alpha-banner.jpg');
});

it('resolves native media via the Bankai Worker without credentials or redirects', async () => {
  const fetchMock = vi.mocked(fetchWithTimeout);
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
    streamUrl: 'https://bankai-anime.bankai-tv.workers.dev/proxy/playlist.m3u8?url=https%3A%2F%2Fmedia.example%2Fsample.m3u8',
    subtitles: [
      { file: 'https://bankai-anime.bankai-tv.workers.dev/proxy/sub.vtt?url=https%3A%2F%2Fmedia.example%2Fen.vtt', label: 'English' },
      { file: 'https://bankai-anime.bankai-tv.workers.dev/proxy/seg.ts?url=https%3A%2F%2Fmedia.example%2Fthumb.vtt', label: 'Thumbnails' },
    ],
  })));
  const signal = new AbortController().signal;
  const stream = await resolveWorkerAnimeStream('bankai:195604/1', signal, 'Black Clover Season 2 — S1 E1');
  expect(stream.url).toBe('https://bankai-anime.bankai-tv.workers.dev/proxy/playlist.m3u8?url=https%3A%2F%2Fmedia.example%2Fsample.m3u8');
  expect(stream.subtitles).toEqual([
    {
      id: 'worker-sub-0',
      name: 'English',
      lang: 'en',
      url: 'https://bankai-anime.bankai-tv.workers.dev/proxy/sub.vtt?url=https%3A%2F%2Fmedia.example%2Fen.vtt',
    },
  ]);
  const [request, options] = fetchMock.mock.lastCall!;
  const reqUrl = new URL(request);
  expect(reqUrl.origin).toBe(WORKER_ORIGIN);
  expect(reqUrl.pathname).toBe('/api/stream');
  expect(reqUrl.searchParams.get('id')).toBe('195604');
  expect(reqUrl.searchParams.get('ep')).toBe('1');
  expect(reqUrl.searchParams.get('server')).toBe('auto');
  expect(reqUrl.searchParams.get('audio')).toBe('dub');
  expect(reqUrl.searchParams.get('title')).toBe('Black Clover Season 2');
  expect(options).toMatchObject({ credentials: 'omit', redirect: 'error', signal });
  expect(isWorkerAnimeSeries('bankai:195604')).toBe(true);
  expect(workerSourceLabel('bankai:195604/1')).toBe('Bankai');
});

it('enriches sparse AnimeVerse series info with AniList about text and artwork', async () => {
  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    data: { Media: {
      id: 21,
      title: { english: 'One Piece', romaji: 'ONE PIECE' },
      description: 'Gold Roger story.',
      genres: ['Action', 'Adventure'],
      coverImage: { extraLarge: 'https://cdn.example/op.jpg' },
      bannerImage: 'https://cdn.example/op-banner.jpg',
      averageScore: 88,
      seasonYear: 1999,
    } },
  })));
  const signal = new AbortController().signal;
  const enriched = await enrichAnimeMetadata('One Piece', {
    seasons: [1],
    episodesBySeason: {
      1: [{ id: 'one-piece/S1/E1', season: 1, episode: 1, title: '', durationSecs: 0, plot: '', poster: '', containerExtension: '', subtitles: [] }],
    },
    backdrop: '', plot: '', cast: '', director: '', genre: '', releaseDate: '',
    episodeRunTimeMins: 0, poster: '', rating: '', imdbId: '', tmdbId: '', year: 0,
  }, signal);
  expect(enriched.plot).toBe('Gold Roger story.');
  expect(enriched.poster).toBe('https://cdn.example/op.jpg');
  expect(enriched.backdrop).toBe('https://cdn.example/op-banner.jpg');
  expect(enriched.episodesBySeason[1][0].poster).toBe('https://cdn.example/op-banner.jpg');
});

it('rejects blocked streams, player pages, and invalid episode IDs', async () => {
  const fetchMock = vi.mocked(fetchWithTimeout);
  const signal = new AbortController().signal;
  fetchMock.mockRejectedValueOnce(new Error('HTTP 401'));
  await expect(resolveZenkaiEpisode('zenkai:42/2', signal)).rejects.toThrow('401');
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
    streamUrl: 'https://player.example/embed',
  })));
  await expect(resolveZenkaiEpisode('zenkai:42/2', signal)).rejects.toThrow('Unsupported');
  await expect(resolveZenkaiEpisode('zenkai:42/2?redirect=other', signal)).rejects.toThrow('Invalid');
});
