# PanFlix design selection report

**Recommendation** — Adopt the dark desktop composition from [design · MacBook Pro 14″ – 1](https://www.figma.com/design/Ml9ejFtI4CeMbd13IuAAy5/Movie-streaming-app--UI-UX-Design--Community-?node-id=2-2). Give the featured title and its preview the space now occupied by the ad and live-streaming tools. Keep Search and Saved one action away. Use [Page 1 · Frame 2](https://www.figma.com/design/Ml9ejFtI4CeMbd13IuAAy5/Movie-streaming-app--UI-UX-Design--Community-?node-id=0-1) for its compact navigation idea only.

I reviewed both pages in Figma’s browser viewer and examined the first rail at 100% zoom. The connector reached its plan limit and the viewer did not expose inspect properties. Sizes below for the reference are visual estimates. The PanFlix tokens, routes, responsive behavior and acceptance checks are proposals. No assets were exported.

## What the reference gets right and where to change it

| Observation | Decision for PanFlix |
| --- | --- |
| The first page has a labeled left menu, a near-black center with a wide illustrated hero, and a lighter navy social sidebar. White headings separate Streaming from Top Charts. Search and Watch list sit above the art. | Keep the clear heading rhythm and easy access to search and saved items. Merge Home, Suggestion and Discover into Home. Move Trending into a rail and Category into Search. |
| The hero ends with a sponsor strip and a profile prompt. A glowing blue Go live button, games, streamers, friends and a chat popover compete with the feature. | Drop the ad, presence indicators, chat, live tools, notification badges and right sidebar. Give the strongest blue button to **Play preview**. Show the title, year, duration or season count and a short synopsis beside it. |
| Three full cards and part of a fourth fit in the center. Each is about 270 wide with a 270 × 195 image, a two-line title, a tiny viewer count and Add. Yellow Live badges repeat on both rails. Large outlined ranking numerals cover artwork. | Use 2∶3 posters for browsing and 16∶9 stills for previews and episodes. Move rank into the caption. Drop viewer counts, repeated “Series” prefixes and live badges. Keep the whole title accessible. Offer a visible, separate Save button. |
| The fourth card and caption disappear under the right panel. The small Add glyph and label look roughly 35 × 12 at 100%. The actual hit area is unknown. | Keep intentional overflow inside each rail. Bring the full focused card into view. Provide Previous, Next and See all. Give each control at least 44 × 44 CSS pixels with 8 px separation, aiming for 48 on touch. |
| Inactive labels, small counts and thin blue outlines appear faint. Page 1 changes to a plum background, bright panel borders, a detached icon strip, and an ellipsis in place of the visible Add action. | Use opaque surfaces, text labels, a consistent Save/Saved toggle and a focus ring. Treat the faint labels as contrast risks pending measurement. Avoid relying on color or an unlabeled icon for state. |

Both visible frames are desktop dashboards. I found no dedicated small-screen, search-result, detail, saved, player or settings frames, or examples of empty, loading, error, keyboard-focus or reduced-effects states. The flow below fills those gaps.

## Visual system

Start with the selected frame’s dark surfaces and blue emphasis. Offer an explicit light option for bright rooms. Keep artwork in its original colors. In both themes, place text and controls on a solid panel when the image crop cannot guarantee contrast.

| Semantic token | Dark default | Light option |
| --- | --- | --- |
| Canvas | `#14151F` | `#F5F7FC` |
| Card, menu and control surface | `#202231` | `#FFFFFF` |
| Heading and body | `#F7F8FC` | `#141927` |
| Secondary text | `#B7BED2` | `#49546A` |
| Primary action and links | `#49BAFF` | `#005D99` |
| Text on primary action | `#091521` | `#FFFFFF` |
| Focus ring | `#89D6FF` | `#004A80` |

Calculated from the proposed solid sRGB colors, the lowest body contrast across canvas and card is 14.83∶1 dark and 16.35∶1 light. Secondary text reaches 8.47∶1 and 7.10∶1 respectively. Button labels reach 8.55∶1 and 6.94∶1. Check actual crops, selected states and overlays separately. Require at least 4.5∶1 for ordinary text and 3∶1 for large type, icons and control boundaries. Use a 3 px focus ring offset by a solid surface gap, including around bright buttons.

The reference uses a clean sans serif, medium card titles and noticeably smaller metadata. Use `system-ui, sans-serif` with no font downloads. Set the feature title at 2–4rem/1.1, weight 700, rail headings at 1.25–1.75rem/1.2, weight 650 or 700, and titles at 1rem/1.3, weight 600. Body copy is 1rem/1.5 up to 60ch. Metadata stays at or above 0.875rem. Reserve two lines for typical card titles, allow reflow at large text sizes and show the full title in details.

## Six MVP flows

| Surface | Interaction and recovery |
| --- | --- |
| Home / Discover · `/` | Lead with one manually selected feature, Play preview, Details and Save. Follow with Trending, Movies and Series. Show Continue previews only when local progress exists. Give unavailable art a title-based placeholder and let failed rails retry independently. |
| Search · `/search` | Match a local catalog by title, genre and movie/series type. Keep the query and filters in the URL so Back restores them. Show the count, active filters, Clear all and an explicit no-results message. A blank query browses all titles. |
| Detail · `/title/[slug]` | Show full title, year, genre, runtime or season count, synopsis, Save and Play preview. For series, select a season and an episode before previewing. Handle unknown titles and unavailable episodes. Back returns to the originating card and scroll position. |
| Watchlist · `/saved` | Use the same Save/Saved toggle everywhere. Store IDs locally with in-memory fallback and a session-only notice if storage fails. Announce additions and removals, offer Undo, and link an empty list to Discover. |
| Player · `/watch/[slug]` | Start paused on a local poster labeled Demo preview. On explicit play, simulate progress with play/pause, seek, restart, end and return states. Use an accessible slider and visible keyboard controls. Offer captions and volume only if a locally cleared clip with audio is later supplied. Keep a missing-preview message and a route back to details. No external streams, embeds, proxies or trackers. |
| Profile / Settings · `/settings` | Use a local guest profile with dark, light and system options, reduced effects and a way to clear local preview history. Explain what stays on the device. Defer account, subscription and social features. |

## Responsive layout and motion

Use a fluid grid with rem-based gutters. Counts below are targets for full visible cards at default text size. A browsing grid wraps. A rail scrolls within its own bounds. Reduce the count when text or controls need more space.

| Width in CSS px | Navigation and feature | Posters / landscape cards |
| --- | --- | --- |
| 320–639 | Four labeled bottom destinations with safe-area padding. Stack artwork, copy and wrapping actions. At 320, two 138 px posters fit with 16 px gutters and a 12 px gap. | 2–3 / 1–2 |
| 640–767 | Use a compact header and place search on its own row when needed. | 3–4 / 2 |
| 768–1023 | Labeled top navigation. Place copy beside the art when it fits. Keep genre filters visible. | 4–5 / 2–3 |
| 1024–1279 | Introduce a slim labeled left menu and a wide feature with a solid copy panel. | 4–5 / 3 |
| 1280–1599 | Widen the catalog, keep a single sidebar and expose rail buttons beside headings. | 5–6 / 3–4 |
| 1600+ | Center the shell at a maximum of 100rem. Keep further space in the margins. | 7 / 4 |

- Use native scrolling for swipes. All rail and player operations also work by tap and keyboard. Keep controls visible without hover. Separate the title link from Save, expose the toggle state and return focus after dismissing a sheet.
- Limit authored animation to compositor-friendly `transform` and `opacity`. Allow a 2 px lift over 140 ms on fine-pointer hover, a 160 ms fade for changed artwork and an 8 px slide over 180 ms for filters. Use a scaled progress fill. Keep focus immediate. Avoid autoplay, animated shadows, blur, layout animation and permanently promoted layers.
- With `prefers-reduced-motion: reduce`, remove transitions, lifts, smooth scrolling and decorative motion. With `prefers-reduced-transparency: reduce`, use solid menus, captions and control backgrounds and skip fades. Apply both independently. Provide an in-app reduced-effects switch and an opaque baseline for unsupported browsers.

## Acceptance checks for the future build

1. Test 320, 375, 414, 640, 768, 1024, 1280, 1440, 1600 and 1920 px, 200% zoom, long titles and landscape phones. Verify keyboard order, visible focus, touch access, no page-level horizontal overflow and no controls obscured by fixed navigation.
2. Walk Home → Search → series → episode preview → Back → Save → Saved → Remove → Undo. Repeat with keyboard only, missing art, unavailable storage, both themes and each reduced-effects preference. Inspect a performance trace for layout or paint during motion.
3. Target **about 150 KiB gzipped initial JavaScript per route**. For each cold production entry, total the gzip sizes of unique initial scripts including shared runtime and hydration. Record deferred chunks separately. Load player logic on demand, use native rails, size local images, reserve aspect ratios and lazy-load offscreen posters.
4. Inspect network requests through all six flows. Require zero external fonts, analytics, trackers, remote artwork or media requests. Use original or cleared local art and sample data. The legacy assets and Firebase setup are excluded.

These are future implementation checks. No bundle, live player or responsive application exists at this stage.
