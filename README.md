# Bankai

Bankai is an LG webOS TV app for live IPTV and anime. Add your own M3U playlist for live channels, or open **Series** to browse the combined anime catalog.

## AI handoff and required change log

**Every AI agent working on Bankai must read [AI_CHANGE_LOG.md](AI_CHANGE_LOG.md) before making changes and update it before handing off.** This is required for Codex, Antigravity, Gemini, and any other agent. The log lets the next agent see what was completed when work moves between tools.

Append exactly one line per completed change. Increment the previous change number, briefly describe what changed, and include the agent name. Keep earlier entries in place.

```text
Change <number> — <what changed> — <AI name>
```

Read [AGENTS.md](AGENTS.md) for repo instructions and [Bankai goal and reusable sources](BANKAI_GOAL_AND_SOURCES.md) for project scope. Editing the goal and sources file requires explicit approval from pixelgig.

## Install on an LG TV

Download [Bankai.ipk](releases/Bankai.ipk). Enable Developer Mode on the TV, connect it to the webOS CLI, and install the package.

    ares-install --device YOUR_TV releases/Bankai.ipk

## Watch

- **Live** plays channels from the M3U URL you add under **Settings → Sources**.
- **Series** lists anime by category. Use **Sources** beside **All Categories** to choose a provider.
- **Bankai** is the default anime source: it uses **AnimeVerse** direct playback first (saving Cloudflare Worker quota) and resolves all remaining titles via `bankai-anime.bankai-tv.workers.dev` (`MegaPlay`, `Vidstream`, `FlixCloud`, and `ACDN` backend servers) with AniList/Jikan artwork and About metadata. **AnimeVerse** is also selectable individually in **Series → Sources**. If a stream is unavailable, Bankai shows an unavailable message and returns to the episode list.

Playback depends on the selected source and TV. Bankai does not bundle an IPTV playlist.

## Build

Run `npm ci`, then `npm run build` and `npm run service:build`. Package the two build folders with the webOS CLI.

    ares-package --no-minify dist build/bundled-service -o releases

## License

Apache License 2.0. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
