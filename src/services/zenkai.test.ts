import { expect, it, vi } from 'vitest';
import { loadZenkaiSeries, resolveZenkaiEpisode, zenkaiSeriesInfo } from './zenkai';
import { fetchWithTimeout } from '../utils/fetch-helper';

vi.mock('../utils/fetch-helper', () => ({ fetchWithTimeout: vi.fn() }));

it('loads a genre without credentials and lists only aired episodes', async () => {
  vi.mocked(fetchWithTimeout).mockResolvedValueOnce(new Response(JSON.stringify({
    data: { Page: { media: [
      { id: 42, title: { english: 'Alpha' }, episodes: 12, status: 'RELEASING', nextAiringEpisode: { episode: 3 } },
      { id: 43, title: { english: 'Bravo' }, status: 'NOT_YET_RELEASED' },
    ] } },
  })));
  const signal = new AbortController().signal;
  const items = await loadZenkaiSeries('zenkai:Drama', signal);
  expect(items.map(item => item.seriesId)).toEqual(['zenkai:42']);
  expect(fetchWithTimeout).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    credentials: 'omit', signal,
  }), 6500);
  const info = await zenkaiSeriesInfo(items[0], signal);
  expect(info?.episodesBySeason[1].map(episode => episode.id)).toEqual(['zenkai:42/1', 'zenkai:42/2']);
});

it('resolves native media without credentials or redirects', async () => {
  const fetchMock = vi.mocked(fetchWithTimeout);
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
    streamUrl: 'https://media.example/sample.m3u8',
  })));
  const signal = new AbortController().signal;
  await expect(resolveZenkaiEpisode('zenkai:42/2', signal)).resolves.toBe('https://media.example/sample.m3u8');
  const [request, options] = fetchMock.mock.lastCall!;
  expect(new URL(request).pathname).toBe('/api/stream');
  expect(new URL(request).searchParams.get('ep')).toBe('2');
  expect(options).toMatchObject({ credentials: 'omit', redirect: 'error', signal });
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
