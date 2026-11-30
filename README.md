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
- **Series** lists anime by category. Use **Sources** beside **All Categories** to browse all providers or choose AnimeVerse, Zenkai, Gogoanime, HiAnime, AnimeDex, or Internet Archive.
- **Internet Archive** offers two classic Japanese anime shorts in **All Anime**. Both MP4 files returned video data without a login and use Bankai’s built-in player. [The Dull Sword](https://archive.org/details/kouichi-junichi-namakura-gatana-1917-4-minute-restored-version) · [Tarō’s Train](https://archive.org/details/taro-san-no-kisha-1929)
- **AnimeVerse** returned direct MP4 data for *Black Clover*, season 2 episode 1, from one of its servers during verification. Playback on LG webOS still needs testing.
- **Gogoanime** and **HiAnime** currently use the public Consumet API. Both catalog endpoints returned HTTP 451 from the verification connection. The **AnimeDex** deployment returned HTTP 402 with `DEPLOYMENT_DISABLED`.
- **Zenkai** returned HTTP 401 from its stream API. Bankai returns to the episode list when a playback source requires verification or returns an unsupported response.

Playback depends on the selected source and TV. Bankai does not bundle an IPTV playlist.

## Build

Run `npm ci`, then `npm run build` and `npm run service:build`. Package the two build folders with the webOS CLI.

    ares-package --no-minify dist build/bundled-service -o releases

## License

Apache License 2.0. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
