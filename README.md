# PanFlix

PanFlix is a frontend for discovering movies and series, saving titles and trying a simulated preview. All sixteen titles are fictional. Artwork is bundled locally, and the player uses a still image with a 30-second timer.

See the [design selection report](docs/panflix-design-report.md) and [audit handoff](docs/claude-audit-handoff.md).

## Local development

Run `pnpm install --frozen-lockfile`, then `pnpm dev`. The project needs no credentials or environment files.

For production checks, run `pnpm typecheck`, `pnpm lint` and `pnpm build`. Start the production server with `pnpm start -H 127.0.0.1 -p 3417` and run `pnpm verify` in another terminal. The Playwright script uses installed Chrome by default. Set `BROWSER_CHANNEL` to `msedge` to use Edge. Screenshots and measurements are ignored under `.review/`.

## Original repository

The source was cloned from [emmzyrayz/movie-flix](https://github.com/emmzyrayz/movie-flix). Its default branch was `master`. The local branch `backup/pre-template-wipe` preserves all 119 files at commit `db6d6b3b70fbae8ef386aa2c7e9294453452e07d` (tree `d08b974f3814f7bc2848049fdfdbffb2c1eb15c3`). Local `main` was created from the same commit. The original checkout had no package manifest or .gitignore.

| Area | Original contents |
| --- | --- |
| Stack | Static HTML, five CSS files and four JavaScript files. No package manager, build pipeline, server code or automated test runner was present. |
| Discovery | `/index.html` had a sliding banner, filters, movie cards, categories and live TV sections. |
| Details | `/assets/html/movie.html` contained a synopsis and cast. `/assets/html/ses-movie.html` added seasons and episodes. |
| Playback and experiments | `/assets/html/video.html` had a player and related titles. `/test.html` and `/vidtest.html` were player experiments. `/404.html` was a Firebase error page. |
| Dependencies | The pages referenced jQuery 3.7.1, Firebase App and Analytics 9.14.0, Plyr, Ionicons 5.5.2, Font Awesome 6.4.2 and Google Fonts Inter. Some pages referenced third-party media or a proxy. No media was fetched or played for this inventory. |
| Local media | 92 JPEGs and 8 PNGs (around 64.6 MiB together), including PanFlix logos, game artwork and wallpapers, plus one 7.66 MiB tutorial MP4. No assets were selected for reuse. |
| Configuration | No `.env*`, standalone Firebase config, lockfile or workflow files were present. `index.html` included Firebase client settings and Analytics initialization. A tracked `firebase-debug.log` was also present. Their contents remain in the original history. |

The original inventory is based on static inspection. The renamed [PanFlix repository](https://github.com/emmzyrayz/panflix) also holds the backup branch. Inspect it without changing the working tree with `git ls-tree -r --name-only backup/pre-template-wipe`.
