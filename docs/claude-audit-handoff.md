# PanFlix frontend audit handoff

## Scope

The App Router UI uses original local WebP art and 16 fictional titles. The player has a still and a 30-second clock. It has no decoder, audio, streaming URL, media entitlement, CDN or external player. Ratings and release information are illustrative. This review covers the new working tree, separate from the legacy code preserved on `master` and `backup/pre-template-wipe`.

## Data and stubbed operations

No API endpoints are implemented. All paths in the first column are page routes. The last column names possible integration points for review only. None is contacted by the prototype.

| Pages | Current implementation | Future server responsibility |
| --- | --- | --- |
| `/`, `/search` | `src/lib/data/provider.ts` exposes a synchronous typed catalog with list, find and search. Title, genre, type and collection filters are local. The URL carries `q`, `genre`, `type` and `list`. | Public catalog queries, validation, pagination and publication rules |
| `/title/[slug]` | Static title pages with a season picker and episode links. Unknown slugs use the missing page. | Return only visible titles and their episodes |
| `/watch/[slug]` | Resolves a slug and one-based `s` and `e` against fixtures. Invalid combinations show the missing page. Preview state stays in the browser. | Check title, episode membership, territory and account entitlement before granting media access |
| `/saved` | Bookmark toggle, removal and undo by slug | Session-scoped list, add and delete operations |
| `/settings` | Guest preferences and local history clearing | Session-scoped profile and history operations |

## Guest data and trust boundaries

- `src/lib/guest.ts` stores one JSON document at `panflix.guest.v1`. It contains theme, reduced-effects choice, saved slugs and at most one current preview per title under normal use. Progress is an integer second with season and episode coordinates. Starting a different episode replaces that title’s prior position when progress changes. Reaching the end or seeking to zero removes it.
- Storage belongs to this origin and browser profile. Anyone sharing the profile can see and change it. There is no encryption, cross-device sync, cross-tab conflict resolution or expiry. Concurrent tabs can overwrite changes. Clearing browser data resets the guest. A read or write failure switches to in-memory state until reload, with an on-screen warning.
- No login, user IDs, session cookies, account records or credentials are required. Guest is a UI label. Local data, query strings and route parameters are untrusted. Never place credentials, private media URLs or access decisions into the guest store or shipped fixtures.
- **IDOR review for future APIs.** Derive the actor from a verified server session. Scope each list, read, update and delete to that actor. Check episode membership and media access on every grant. Client-side filtering, hidden controls and hard-to-guess slugs cannot enforce those checks. Include tests for anonymous access and two distinct accounts when adding a backend. Keep private responses out of shared caches.
- The legacy Git history still contains the previous client configuration and log. Neither is in the new app. Do not restore them into the frontend.

## Reproduction

Use the [README](../README.md) commands. The local Playwright suite in `tests/verify.mjs` uses Chrome with isolated contexts. It records page requests, checks for errors, horizontal overflow and undersized rendered controls, and saves local measurements and screenshots under ignored `.review/`. The matrix uses 320, 375, 390, 414, 640, 768, 844 (landscape), 1024, 1280, 1440, 1600 and 1920 CSS pixels.

Cold loads use a fresh context per URL and sum each distinct requested script response once through network idle. The script gzips decoded bodies with Node’s default gzip compression. Inline scripts, including framework data embedded in HTML, are gzipped together and reported separately. Static assets, CSS and server component payloads fetched as data are outside the script total. Links disable speculative route prefetching. The player route code loads on navigation. No frame or media bytes stream in response to Play.

## Production measurements

Chrome 159.0.8154.113, Next.js 16.5.3, React 19.3.1 and Tailwind CSS 4.3.5 on Windows. Seven scripts loaded per cold entry. The last column is a conservative sum of the two separately compressed measurements, in KiB.

| Entry | Script files | Inline | Combined |
| --- | ---: | ---: | ---: |
| `/` | 145.27 | 1.27 | 146.54 |
| `/search` | 145.89 | 1.35 | 147.24 |
| `/title/the-hollow` | 145.53 | 1.61 | 147.14 |
| `/title/orbit` | 145.53 | 1.54 | 147.07 |
| `/saved` | 145.47 | 1.41 | 146.88 |
| `/watch/orbit` | 145.96 | 2.01 | 147.97 |
| `/watch/the-hollow?s=2&e=1` | 145.96 | 2.05 | 148.01 |
| `/settings` | 143.48 | 1.41 | 144.89 |

The largest combined sample leaves about 2 KiB below 150 KiB. Recheck after changing framework versions, the shared shell or catalog imports. The entire mock catalog currently ships to the browser. Replace it with paginated public results before increasing the catalog substantially.

## Verification limits

The suite exercises touch navigation, keyboard search and Back, filters, episode selection, pause and resume, seeking and restart, watchlist reload and undo, storage denial, light theme persistence, reduced motion and reduced transparency. These are emulated Chrome viewport and preference checks. Physical devices, assistive technologies, other browser engines and production authentication remain outside this run. The visual checks do not certify WCAG conformance.
