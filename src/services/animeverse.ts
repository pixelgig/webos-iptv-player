import type { Episode, PlaylistEntry, SeriesInfo, SeriesItem } from '../types';
import { fetchWithTimeout } from '../utils/fetch-helper';

const DATABASE = 'https://animeverse-9eada-default-rtdb.firebaseio.com';
const SERVERS = ['server2_links', 'anime_links', 'server3'];
const QUALITIES = ['720p', '480p', '1080p'];
export const ANIMEVERSE: PlaylistEntry = {
  id: 'bankai-animeverse', name: 'AnimeVerse', url: DATABASE,
};
const catalogRequests = new WeakMap<AbortSignal, Promise<SeriesItem[]>>();

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function mediaUrl(value: unknown, video = false): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return !video || /\.(mp4|m3u8|mkv|webm)$/i.test(url.pathname) ? url.href : '';
  } catch {
    return '';
  }
}

async function read(path: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetchWithTimeout(`${DATABASE}/${path}.json`, {
    signal, credentials: 'omit', cache: 'no-store',
  }, 8000);
  return response.json();
}

export function loadAnimeVerseSeries(signal: AbortSignal): Promise<SeriesItem[]> {
  const existing = catalogRequests.get(signal);
  if (existing) return existing;
  const pending = fetchCatalog(signal).catch(error => {
    catalogRequests.delete(signal);
    throw error;
  });
  catalogRequests.set(signal, pending);
  return pending;
}

async function fetchCatalog(signal: AbortSignal): Promise<SeriesItem[]> {
  const catalog = record(await read('all_anime', signal));
  const series = new Map<string, SeriesItem>();
  for (const name of Object.keys(catalog)) {
    const item = record(catalog[name]);
    const category = String(item.category ?? '').trim().toLowerCase();
    if (!name.trim() || category === 'movie' || category === 'movies') continue;
    const seriesId = name.toLowerCase().replace(/ /g, '-').replace(/[:']/g, '');
    if (!series.has(seriesId)) {
      series.set(seriesId, {
        accountId: ANIMEVERSE.id, seriesId, name,
        categoryId: ANIMEVERSE.id + (category && /^[a-z -]{1,30}$/.test(category) ? ':' + category : ''),
        poster: mediaUrl(item.image), rating: typeof item.rating === 'number' ? String(item.rating) : '',
        addedAt: typeof item.timestamp === 'number' ? item.timestamp : undefined,
      });
    }
  }
  return Array.from(series.values());
}

function episodeSources(value: unknown): string[] {
  const qualities = record(value);
  return QUALITIES.map(quality => {
    const item = qualities[quality];
    return mediaUrl(typeof item === 'string' ? item : record(item).link, true);
  }).filter(Boolean);
}

function requestServers(slug: string, signal: AbortSignal, episodePath = '') {
  return SERVERS.map(async server => {
    try {
      return { ok: true, value: await read(`${server}/${encodeURIComponent(slug)}${episodePath}`, signal) };
    } catch {
      return { ok: false, value: null };
    }
  });
}

export async function loadAnimeVerseInfo(slug: string, signal: AbortSignal): Promise<SeriesInfo> {
  const servers = await Promise.all(requestServers(slug, signal));
  if (signal.aborted || !servers.some(result => result.ok)) throw new Error('AnimeVerse episode lookup failed');
  const episodesBySeason: Record<number, Episode[]> = {};
  for (const server of servers) {
    const seasons = record(server.value);
    for (const seasonKey of Object.keys(seasons)) {
      if (!/^S[1-9]\d*$/.test(seasonKey)) continue;
      const season = Number(seasonKey.slice(1));
      const items = record(seasons[seasonKey]);
      for (const episodeKey of Object.keys(items)) {
        if (!/^E[1-9]\d*$/.test(episodeKey) || !episodeSources(items[episodeKey]).length) continue;
        const episode = Number(episodeKey.slice(1));
        if (!Number.isSafeInteger(season) || !Number.isSafeInteger(episode)) continue;
        const list = episodesBySeason[season] ?? (episodesBySeason[season] = []);
        if (list.some(item => item.episode === episode)) continue;
        list.push({
          id: `${slug}/${seasonKey}/${episodeKey}`, season, episode, title: '',
          durationSecs: 0, plot: '', poster: '', containerExtension: '', subtitles: [],
        });
      }
    }
  }
  const seasons = Object.keys(episodesBySeason).map(Number).sort((a, b) => a - b);
  for (const season of seasons) episodesBySeason[season].sort((a, b) => a.episode - b.episode);
  return {
    seasons, episodesBySeason, backdrop: '', plot: '', cast: '', director: '', genre: '',
    releaseDate: '', episodeRunTimeMins: 0, poster: '', rating: '', imdbId: '', tmdbId: '', year: 0,
  };
}

export async function resolveAnimeVerseEpisode(id: string, signal: AbortSignal, previous = ''): Promise<string> {
  const match = /^(.+)\/(S[1-9]\d*)\/(E[1-9]\d*)$/.exec(id);
  if (!match) throw new Error('Invalid AnimeVerse episode ID');
  const servers = requestServers(match[1], signal, `/${match[2]}/${match[3]}`);
  let sameServer: string | undefined;
  for (const server of servers) {
    const result = await server;
    if (signal.aborted) throw new Error('AnimeVerse episode lookup canceled');
    const urls = episodeSources(result.value);
    if (!urls.length) continue;
    if (!urls.includes(previous)) return urls[0];
    sameServer = sameServer ?? urls.find(url => url !== previous);
  }
  if (sameServer) return sameServer;
  throw new Error('No compatible AnimeVerse media');
}
