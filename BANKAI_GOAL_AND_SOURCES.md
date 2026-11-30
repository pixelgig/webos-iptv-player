# Bankai goal and reusable sources

**Owner-controlled document. Obtain explicit confirmation from pixelgig before editing, replacing, renaming, or deleting this file.** Record implementation updates in [AI_CHANGE_LOG.md](AI_CHANGE_LOG.md).

Bankai is a lightweight LG webOS TV app for live IPTV from a user-provided M3U playlist and anime from supported sources. The TV UI offers a combined anime catalog organized by category, a source selector, and playback without a provider account form.

| Source | How Bankai uses it | Where to reuse it |
| --- | --- | --- |
| Bankai (default) | Combines AnimeVerse direct playback (to save Worker quota) with the AniList/Jikan metadata catalog and routes non-AnimeVerse episodes through `bankai-anime.bankai-tv.workers.dev` (`server=auto` across `MegaPlay`, `Vidstream`, `FlixCloud`, `ACDN`) with edge-cached stream resolution and proxied HLS/subtitles. | [Bankai adapter](src/services/zenkai.ts), [Worker backend](../bankai-worker/src/worker.js), [Zenkai backup](docs/zenkai-backup.md) |
| AnimeVerse | Reads public catalog metadata and fetches a fresh direct-media URL when an episode starts, enriching missing posters/about text from AniList/Jikan. | [AnimeVerse adapter](src/services/animeverse.ts) |
| AniList & Jikan | Supply title metadata, cover/banner artwork, episode thumbnails, genres, and synopsis text for the catalog and detail screens. | [Catalog & metadata scraper](src/services/zenkai.ts) |
| M3U | Accepts the owner's playlist URL through Settings. No default playlist is bundled. | [Playlist service](src/services/playlist-service.ts) |

The [combined catalog](src/services/anime-catalog.ts) groups titles by category and deduplicates matching display names within each category. Provider-specific episode IDs preserve the correct playback route. A future adapter can return the same catalog and episode types and resolve playback at selection time. Keep account credentials, media session links, SSH keys, and customer playlists out of Git. A source that returns metadata can still fail at playback time, so verify on the TV before treating it as reliable.
