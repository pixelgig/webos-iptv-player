# Bankai goal and reusable sources

**Owner-controlled document. Obtain explicit confirmation from pixelgig before editing, replacing, renaming, or deleting this file.** Record implementation updates in [AI_CHANGE_LOG.md](AI_CHANGE_LOG.md).

Bankai is a lightweight LG webOS TV app for live IPTV from a user-provided M3U playlist and anime from supported sources. The TV UI offers a combined anime catalog organized by category, a source selector, and playback without a provider account form.

| Source | How Bankai uses it | Where to reuse it |
| --- | --- | --- |
| AnimeVerse | Reads public catalog metadata and fetches a fresh direct-media URL when an episode starts. The native player tries an alternate direct link once after a playback error. | [AnimeVerse adapter](src/services/animeverse.ts) |
| Zenkai | Opens the documented player with an AniList media ID and one-based episode number. On webOS this opens the TV browser. The source controls its own player, upstream failover, and progress. | [Zenkai adapter](src/services/zenkai.ts), [embed documentation](https://zenkaii.pages.dev/api) |
| Gogoanime | Reads public catalog metadata and resolves direct HLS streams for native in-app playback across Sub and Dub anime. | [Gogoanime adapter](src/services/gogoanime.ts) |
| HiAnime | Resolves catalog metadata and direct HLS streams with multi-quality and soft-subtitle streams. | [HiAnime adapter](src/services/hianime.ts) |
| AnimeDex | Reads public anime catalog metadata and resolves direct HLS / MP4 streams for native in-app playback. | [AnimeDex adapter](src/services/animedex.ts) |
| AniList | Supplies title metadata, category membership, artwork, and episode counts for the Zenkai catalog. | [Catalog query](src/services/zenkai.ts), [API terms](https://github.com/AniList/docs/blob/master/docs/guide/terms-of-use.md) |
| M3U | Accepts the owner's playlist URL through Settings. No default playlist is bundled. | [Playlist service](src/services/playlist-service.ts) |

The [combined catalog](src/services/anime-catalog.ts) groups titles by category and deduplicates matching display names within each category. Provider-specific episode IDs preserve the correct playback route. A future adapter can return the same catalog and episode types and resolve playback at selection time. Keep account credentials, media session links, SSH keys, and customer playlists out of Git. A source that returns metadata can still fail at playback time, so verify on the TV before treating it as reliable.
