# PanFlix catalog and trailer audit

## Scope and setup

PanFlix uses Next.js App Router with two server-selected modes. Work is local to PanFlix `main`. Nothing here requires a branch change, deployment or access to another repository.

- Leave `TMDB_API_READ_TOKEN` unset for the original 16 fictional titles, local art, clock-based 30-second previews and local recommendations. No API calls or third-party embeds are needed. A YouTube key alone does not enable remote lookups.
- For the live catalog set the read token in the server environment. Optionally set `YOUTUBE_API_KEY` for curated ID checks, unofficial video validation and the YouTube Data API v3 search fallback. Restrict that key to this API and set project quota limits. Never expose either value through client variables, fixture files, query strings or logs. Restart the local server after edits. Configure Vercel separately before a future deployment.
- A configured but unavailable TMDB service shows an unavailable state. It never assigns a fictional title to a live ID. Existing local preview links stay usable.
- The live Credits footer uses the [approved TMDB mark](https://www.themoviedb.org/about/logos-attribution) from [blue_short.svg](https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg) unmodified in `public/tmdb.svg`. This product uses the TMDB API but is not endorsed or certified by TMDB. Review [TMDB licensing](https://developer.themoviedb.org/docs/faq) before commercial use.

## Data flow

| Route | Behavior |
| --- | --- |
| `/` | Server lists weekly trending, popular movies, popular series, top rated, upcoming and now playing. The featured carousel loops through up to four highlights every seven seconds. Cards carry compact title snapshots. |
| `/search` | Server accepts bounded title, genre, type, collection and page values. Genre browsing uses discover. Text searches use movie and TV search with genre filtering on the returned page. A sparse page can still have a next page. |
| `/title/movie-<id>`, `/title/tv-<id>` | TMDB details, cast and roles, directors or creators, votes and score, known financials in USD, release and production data, external IMDb link. One requested season and its episode synopses load at a time. Missing fields are omitted. Scores are TMDB scores. |
| `/watch/[slug]` | Live titles show a backdrop until a Watch Trailer click. Both the title and watch pages show deduplicated recommendations supplemented by similar titles, excluding the current ID. Nigerian titles also use country-filtered discovery. Only non-Nigerian titles fall back to unrestricted genre discovery when both lists are empty. Mock pages rank other fixtures by shared genres. |
| `POST /api/trailer/[slug]` | The handler checks the browser origin, fetch metadata and custom header. It accepts only canonical TMDB slugs, looks up title and year itself and returns a validated video ID or null. No arbitrary user search string or external URL is accepted. |
| `/saved`, `/settings` | Guest bookmarks, local preview history and display preferences. A saved TMDB card is a browser snapshot. Its title page reads the current server data. |

## Provider and quota checks

- `src/lib/data/tmdb.ts` is server-only. Requests use a bearer header, fixed API origin, eight-second timeout and Next data cache. Revalidation intervals are 15 minutes for text search, one hour for collections, six hours for details, seasons and video lists, and one day for genres. A 429 starts a worker-local cooldown based on Retry-After with a one-minute default. No immediate retries. Remote artwork comes directly from the TMDB image CDN. Only allowlisted image filenames enter the image URLs.
- Both live pages use `src/lib/data/recommendations.ts`. For Nigerian productions, each list contains up to ten distinct Nigerian titles of the same media type and excludes the current title. Short lists stay short. TV candidates must explicitly include NG in their countries of origin. Movie lists sometimes omit origin, so a Nigerian discovery filter can establish it for those rows. Non-Nigerian productions keep TMDB order.
- Nigerian series draw from two cached discovery pages and must share a genre when the source lists genres. A language-specific page for non-English titles, company discovery and one creator or lead’s TV credits can bring the total to five parallel lookups, cached for six hours. Shared genres, language and credits rank first. Release-year proximity, poster availability and a deterministic score from both IDs break ties on the server. Identical inputs yield the same order. If only ten eligible candidates exist, different series can still share a set.
- The homepage crossfades artwork and animates text vertically. The tallest slide sets the height and inactive slides are inert. The dots select a title. Hovering over the copy or hiding the tab suspends rotation. Focusing an action pauses it until resumed. Reduced motion and the guest reduced-effects setting disable autoplay and transitions. Detail pages stay static.
- The server checks the verified TMDB media type and numeric ID against `curated` in `src/lib/data/trailers.ts`. The Wildflower, Deep Cover, The Plan, Cordelia and Abattoir have reviewed trailer IDs. Only Tinsel allows the reviewed season-one promo. The second audit added The Griot (Degzy Films teaser), Breaded Life (Biodun Stephen), Malaika, Òlòtūré (EbonyLife Films, movie only) and ETiTi (Basketmouth). The Antique, Doctors’ Quarters, Things Fall Apart and Dérè: An African Tale always show external search. Keep Dérè (`tv-207907`) there until the 2016 trailer and 2017 series identity are reconciled.
- Curated IDs require a fresh YouTube metadata check on click. Concurrent checks of the same ID share a request. A valid ID skips search and both 24-hour caches. If the ID fails validation, the automatic resolver can select another video under its usual rules. It excludes the failed ID even from official TMDB results and cached searches. No valid alternative means the external link.
- For automatic matching, the first choice is an official YouTube **Trailer** from TMDB, followed by an official **Teaser**. If neither is present, the app checks valid YouTube Trailer and Teaser IDs explicitly marked unofficial against YouTube metadata when a key is configured. Any YouTube entry blocks text search, including rejected videos, clips and malformed IDs. Failed or malformed video lookups are not a confirmed miss. Only a confirmed absence and a configured key enable [search.list](https://developers.google.com/youtube/v3/docs/search/list). The query uses title, year and “official trailer” with short, embeddable, syndicated video filters.
- At most five distinct IDs go into a single [videos.list](https://developers.google.com/youtube/v3/docs/videos/list) metadata request. Unofficial TMDB entries skip search and use only this request. Both paths use the same six-second timeout and validation rules. Missing metadata, private, live or unembeddable uploads, and durations outside 10–239 seconds are rejected. An unverified ID never goes straight from search to the player.
- Matching requires the normalized title and a trailer or teaser label. Publication timing, explicit years, format and unrelated content labels can rule out a match. TMDB cast, creators and studio names provide supporting evidence. Display names are ranking signals, not verified channel identities. A conservative miss shows the external search link. Foreign-language titles, reuploads and legitimate trailers longer than the cutoff can be missed.
- For automatic matching, the v2 Next Data Cache stores checked shortlists and misses for 86,400 seconds. Each request scores the cached results against its own production, so even rejected matches avoid repeat searches. A warm process shares in-flight requests and limits itself to 90 distinct searches and a separate 90 direct metadata batches in a rolling day. A 403 or 429 at either API step pauses further calls. This ceiling is per process. Concurrent cold instances can exceed a single worker’s limit. Google Cloud project quotas are the global enforcement point.
- The trailer button carries a one-use client navigation intent. Direct watch URLs and reloads require another click. No YouTube SDK or player is loaded during discovery. The iframe uses the privacy-enhanced YouTube host. The external search link remains available if playback is restricted. No full movie or episode streams are provided.

## Guest data and trust boundaries

- `src/lib/guest.ts` stores one JSON document at `panflix.guest.v1`. It contains theme, reduced-effects choice, saved slugs, validated TMDB card snapshots and at most one current preview per title under normal use. Progress is an integer second with season and episode coordinates. Starting a different episode replaces that title’s prior position when progress changes. Reaching the end or seeking to zero removes it.
- Storage belongs to this origin and browser profile. Anyone sharing the profile can see and change it. There is no encryption, cross-device sync, cross-tab conflict resolution or expiry. Concurrent tabs can overwrite changes. Clearing browser data resets the guest. A read or write failure switches to in-memory state until reload, with an on-screen warning.
- Visitors do not need an account. Guest is a UI label. Local data, query strings and route parameters are untrusted. Never place credentials, private media URLs or access decisions into the guest store or shipped fixtures.
- **IDOR review for future APIs.** Derive the actor from a verified server session. Scope each list, read, update and delete to that actor. Check episode membership and media access on every grant. Client-side filtering, hidden controls and hard-to-guess slugs cannot enforce those checks. Include tests for anonymous access and two distinct accounts when adding a backend. Keep private responses out of shared caches.
- The legacy Git history still contains the previous client configuration and log. Neither is in the new app. Do not restore them into the frontend.

## Reproduction

Run `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm build`. The unit tests use Node's native TypeScript stripping. Each curated video has regression coverage for a cached miss, media-type isolation, failed validation and an alternate teaser. The token-free browser suite is documented in the [README](../README.md). It covers twelve viewport widths from 320 through 1920, carousel wraparound, pause and resume, stable height, reduced motion, keyboard and touch flows, themes, guest storage, episode selection and preview progress.

To exercise the TMDB mode without real keys, run the following in a separate disposable PowerShell session after building. The preload refuses real credentials and substitutes fixture JSON for upstream fetches.

```powershell
$env:TMDB_API_READ_TOKEN = 'mock-tmdb-only'
$env:YOUTUBE_API_KEY = 'mock-youtube-only'
node --import ./tests/tmdb-mock.mjs node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3479
```

Run `node tests/verify-tmdb.mjs` from another terminal. Stop the test server when done. The suite intercepts art and embeds, checks no trailer request precedes a click, verifies cast, financial data, series navigation, recommendations, saved titles and both trailer providers. It checks that *Baby Farm* opens a validated unofficial trailer and prioritizes *Wura* on both pages. It also checks the Tinsel promo and an unembeddable Deep Cover override that appears in stale TMDB data. It exercises a long upload followed by a valid trailer, a repeated rejection, external search and TMDB 429. A warm data cache can eliminate upstream mock calls on repeat runs.

Regression cases in `tests/trailers.test.mjs` cover the wrong productions for *Different Worlds* and *The Party*, the full-length *A Child Called Stay* upload and valid *Elevator Baby* and *Bandish Bandits* trailers. Additional cases cover unofficial IDs for *Chief Daddy*, *Áfàméfùnà*, *Baby Farm* and *The Smart Money Woman*. The ranking tests in `tests/recommendations.test.mjs` cover sparse Nigerian metadata, shared credits, local languages, Nigerian eligibility, discovery outages and both groups of four series that previously shared recommendation sets. These tests use fixed metadata and consume no live search quota.

## Measurement and review limits

Initial script sizes from local production builds in Chrome 159, in KiB gzip. The two watch entries are the largest script samples. The mock provider data is intentionally small.

| Entry | Script files | Inline data |
| --- | ---: | ---: |
| Demo home | 146.83 | 1.78 |
| Demo series preview | 148.13 | 2.28 |
| Mock TMDB home | 146.83 | 2.41 |
| Mock TMDB movie | 147.10 | 2.60 |
| Mock TMDB watch | 148.13 | 2.61 |

Cold-page measurements sum gzipped script responses once per URL. Inline HTML scripts including serialized React data are measured separately. Live result lengths, image bytes and the clicked third-party player vary independently of the 150 KiB initial script budget. The browser tests use local Chrome with emulated viewports. Live API credentials, real YouTube playback permissions, deployed caching, provider quotas across instances and physical devices still need verification.
