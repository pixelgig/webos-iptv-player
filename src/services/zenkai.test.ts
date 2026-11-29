import { expect, it, vi } from 'vitest';
import { loadZenkaiSeries, zenkaiEmbedUrl, zenkaiSeriesInfo } from './zenkai';
import { fetchWithTimeout } from '../utils/fetch-helper';

vi.mock('../utils/fetch-helper', () => ({ fetchWithTimeout: vi.fn() }));

it('loads a genre without credentials and maps only aired episodes to embed URLs', async () => {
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
  const embed = new URL(zenkaiEmbedUrl('zenkai:42/2')!);
  expect(embed.pathname).toBe('/embed');
  expect(embed.searchParams.get('id')).toBe('42');
  expect(embed.searchParams.get('ep')).toBe('2');
  expect(zenkaiEmbedUrl('zenkai:42/2?redirect=other')).toBeNull();
});
