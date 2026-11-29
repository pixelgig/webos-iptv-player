# Bankai

Bankai is an LG webOS TV app for live IPTV and anime. Add your own M3U playlist for live channels, or open **Series** to browse the combined anime catalog.

## Install on an LG TV

Download [Bankai.ipk](releases/Bankai.ipk). Enable Developer Mode on the TV, connect it to the webOS CLI, and install the package.

    ares-install --device YOUR_TV releases/Bankai.ipk

## Watch

- **Live** plays channels from the M3U URL you add under **Settings → Sources**.
- **Series** lists anime by category. Use **Sources** beside **All Categories** to browse both providers or choose AnimeVerse or Zenkai.
- **AnimeVerse** plays in Bankai. **Zenkai** opens its player in the TV browser. Return to Bankai from the LG Home screen.

Playback depends on the selected source and TV. Bankai does not bundle an IPTV playlist.

## Build and handoff

Run `npm ci`, then `npm run build` and `npm run service:build`. Package the two build folders with the webOS CLI.

    ares-package --no-minify dist build/bundled-service -o releases

- [Bankai goal and reusable sources](BANKAI_GOAL_AND_SOURCES.md)
- [AI change log](AI_CHANGE_LOG.md)

## License

Apache License 2.0. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
