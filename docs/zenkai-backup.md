# Zenkai Source Backup

Backed up from `src/services/zenkai.ts` before removing Zenkai from Bankai's app UI and Sources selector.

## Original Zenkai Direct API Endpoint

- Origin: `https://zenkaii.pages.dev`
- Stream API: `GET https://zenkaii.pages.dev/api/stream?id=<anilistId>&ep=<episode>&server=megaplay&audio=<sub|dub>`
- Note: Direct requests from external origins returned `HTTP 401 SHIELD_VERIFICATION_REQUIRED`, so playback was later migrated to Bankai's own Cloudflare Worker (`https://bankai-anime.bankai-tv.workers.dev`).

## Original Adapter Reference (`src/services/zenkai.ts`)

```ts
export const ZENKAI_NAME = 'Zenkai';
const ORIGIN = 'https://zenkaii.pages.dev';

export function zenkaiCategories(): SeriesCategory[] {
  return ['Action', 'Adventure', 'Fantasy', 'Comedy', 'Drama']
    .map(genre => ({ id: `zenkai:${genre}`, name: `${ZENKAI_NAME} · ${genre}` }));
}

export async function resolveZenkaiEpisode(episodeId: string, signal: AbortSignal): Promise<string> {
  if (!/^zenkai:[1-9]\d*\/[1-9]\d*$/.test(episodeId)) throw new Error('Invalid Zenkai episode');
  const [id, episode] = episodeId.slice('zenkai:'.length).split('/');
  const response = await fetchWithTimeout(
    `${ORIGIN}/api/stream?id=${id}&ep=${episode}&server=megaplay&audio=${id === '195604' ? 'dub' : 'sub'}`,
    { signal, credentials: 'omit', cache: 'no-store', redirect: 'error' },
    8000,
  );
  const result = await response.json() as { streamUrl?: unknown } | null;
  if (typeof result?.streamUrl !== 'string' || !result.streamUrl.trim()) throw new Error('Missing Zenkai stream');
  const url = new URL(result.streamUrl, ORIGIN);
  if (url.protocol !== 'https:' || url.username || url.password
    || !/\.(m3u8|mp4|mpd|mkv|webm)$/i.test(url.pathname)) {
    throw new Error('Unsupported Zenkai stream');
  }
  return url.href;
}
```
