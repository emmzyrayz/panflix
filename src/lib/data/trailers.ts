// Only server-sourced TMDB metadata may form a search query.
export type Source = {
  tmdbId: number; name: string; year: number; media: "movie" | "tv"; videos: unknown;
  studios?: string[]; people?: string[];
};
type Candidate = { id: string; title: string; channel: string; uploaded: number };
type Matches = Candidate[] | null;
// A list of known TMDB IDs must never turn into a text search.
type Query = string | string[];
export type Lookup = (query: Query | { curatedId: string }) => Promise<Matches>;
const batchSize = 5;

// Only these exact pairs bypass automatic title/year scoring. A null entry
// intentionally keeps the external link until an embeddable trailer is verified.
const curated = new Map<string, string | null>([
  ["movie-1002450", "tWAa_wKRnW4"], // The Wildflower
  ["movie-1007216", "wILFLE-Pg6g"], // Deep Cover
  ["tv-223646", "B2X2ljh98Ak"],     // The Plan
  ["movie-1127135", "VRXOyUHXfbU"], // Cordelia
  ["tv-262412", "krVY6ElRnt0"],     // Abattoir
  ["tv-279364", "FWHQq2HCQCE"],     // Tinsel, season 1 promo only
  ["movie-1007088", "vtB2T5bPfsQ"], // The Griot, Degzy Films teaser
  ["movie-986444", "Z8Mv0jVeCV0"],  // Breaded Life, Biodun Stephen
  ["movie-1210733", "28HWl8ZNUPw"], // Malaika
  ["movie-642803", "hR7eGhTnOxw"],  // Òlòtūré, EbonyLife Films
  ["tv-303978", "QwXXanTf3Ck"],     // ETiTi, Basketmouth
  ["tv-207907", null],               // Dérè: An African Tale, pending identity review
  ["movie-527593", null],            // The Antique
  ["tv-298163", null],               // Doctors' Quarters
  ["tv-305098", null]                // Things Fall Apart
]);

function validId(id: unknown): id is string {
  return typeof id === "string" && /^[\w-]{11}$/.test(id);
}

function normalize(text: string) {
  return text.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replace(/['’]/g, "").replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// Require the whole work name, including articles, subtitles and sequel numbers.
// Only recognizable trailer descriptors may come between the name and the label.
const descriptor = /^(?:official|international|final|first|new|full|hd|4k|movie|film|series|tv|season|one|1|nollywood|bollywood|english|hindi|theatrical|red|band|(?:19|20)\d{2})$/;
const unrelated = /\b(?:full (?:movie|film|episode|series)|feature length|complete|watch now|recaps?|reviews?|reactions?|breakdown|explained|analysis|clips?|scenes?|soundtrack|music video|gameplay|video game|fan ?made|fan (?:trailer|edit)|concept|fake|parody|remake|ai generated|unofficial|mashup|behind the scenes|interview|spoilers?)\b/;

function score(source: Source, video: Candidate) {
  const name = normalize(source.name);
  const title = normalize(video.title);
  if (!name || !title.startsWith(name + " ")) return 0;
  const suffix = title.slice(name.length + 1);
  const label = /\b(trailer|teaser)\b/.exec(suffix);
  if (!label || unrelated.test(suffix)) return 0;
  const before = suffix.slice(0, label.index).trim();
  if (before && !before.split(" ").every(word => descriptor.test(word))) return 0;
  if (source.media === "movie" && /\b(series|season|episode|s\d+)\b/.test(suffix)) return 0;
  if (source.media === "tv" && /\b(movie|film|episode|season (?!1\b|one\b)|s\d+)\b/.test(suffix)) return 0;

  const years = suffix.match(/\b(?:19|20)\d{2}\b/g) ?? [];
  if (years.some(year => Number(year) !== source.year)) return 0;
  // Reject older adaptations and late reuploads, even if the title is identical.
  const offset = video.uploaded - source.year;
  if (offset < -1 || offset > 1 || (offset > 0 && !years.length)) return 0;
  const channel = normalize(video.channel);
  const studio = source.studios?.some(s => {
    const brand = normalize(s);
    return brand.length >= 3 && (channel === brand || channel.startsWith(brand + " "));
  });
  const credit = source.people?.some(person => {
    const full = normalize(person);
    return full.includes(" ") && (" " + suffix + " ").includes(" " + full + " ");
  });
  // A short generic title needs independent evidence beyond publication date.
  if (!years.length && !studio && !credit && !name.replace(/^(the|an|a) /, "").includes(" ")) return 0;
  return 1 + (label[1] === "trailer" ? 2 : 0) + (/\bofficial\b/.test(suffix) ? 2 : 0)
    + (years.length ? 2 : 0) + (studio ? 4 : 0) + (credit ? 3 : 0);
}

export async function resolveTrailer(source: Source, lookup?: Lookup) {
  const { videos, name, year } = source;
  const override = curated.get(source.media + "-" + source.tmdbId);
  if (override === null) return null;
  if (override && lookup) {
    const checked = await lookup({ curatedId: override }).catch(() => null);
    if (checked?.some(video => video.id === override)) return override;
  }
  // A failed override can also appear in TMDB or an older cached shortlist.
  // Exclude it from every fallback, including the trusted official path.
  if (!Array.isArray(videos)) return null;
  const candidates = videos.filter(v => v?.site === "YouTube");
  for (const type of ["Trailer", "Teaser"]) {
    const pick = candidates.find(v => v.type === type && v.official === true && validId(v.key) && v.key !== override);
    if (pick) return pick.key as string;
  }
  if (!lookup || !name || !year ||
      videos.some(v => !v || typeof v.site !== "string")) return null;
  const ids = new Set<string>();
  for (const type of ["Trailer", "Teaser"]) {
    for (const v of candidates) {
      if (v.type === type && v.official === false && validId(v.key) && v.key !== override) ids.add(v.key);
    }
  }
  // Even a clip, invalid ID or failed validation blocks search.list.
  if (candidates.length && !ids.size) return null;
  const matches = await lookup(ids.size ? [...ids].slice(0, batchSize) : name + " " + year + " official trailer");
  let best = 0;
  let id: string | null = null;
  for (const video of matches ?? []) {
    if (video.id === override) continue;
    const points = score(source, video);
    if (points > best) {
      best = points;
      id = video.id;
    }
  }
  return id;
}

type Video = {
  id?: string;
  snippet?: { title?: string; publishedAt?: string; channelTitle?: string; liveBroadcastContent?: string };
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean; privacyStatus?: string; uploadStatus?: string };
};

function candidate(video: Video): Candidate | null {
  const {id, snippet, contentDetails, status} = video;
  if (!validId(id) || typeof snippet?.title !== "string" || typeof snippet.publishedAt !== "string" ||
      snippet.liveBroadcastContent !== "none" || status?.embeddable !== true ||
      status.privacyStatus !== "public" || status.uploadStatus !== "processed") return null;
  // YouTube returns ISO 8601 durations. Reject hour/day forms and incomplete data.
  const time = /^PT(?:(\d+)M)?(?:(\d+)S)?$/.exec(contentDetails?.duration ?? "");
  if (!time) return null;
  const seconds = Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0);
  const uploaded = new Date(snippet.publishedAt).getUTCFullYear();
  if (seconds < 10 || seconds >= 240 || !Number.isFinite(uploaded)) return null;
  return { id, title: snippet.title, channel: snippet.channelTitle ?? "", uploaded };
}

export const day = 86400;

// Cache the checked shortlist so different productions sharing a query still
// apply their own TMDB evidence, without making another YouTube search.
export function youtubeLookup(key: string, request: typeof fetch, now = Date.now): Lookup {
  type CacheEntry = { expires: number; result: Promise<Matches> };
  const searches = new Map<string, CacheEntry>();
  const batches = new Map<string, CacheEntry>();
  const pending = new Map<string, Promise<Matches>>();
  let blockedUntil = 0;

  async function get<T>(endpoint: "search" | "videos", params: Record<string, string>, signal: AbortSignal) {
    if (now() < blockedUntil) return null;
    const url = new URL("https://www.googleapis.com/youtube/v3/" + endpoint);
    url.search = new URLSearchParams(params).toString();
    const res = await request(url, {
      headers: { "x-goog-api-key": key }, cache: "no-store", redirect: "error", signal
    });
    if (res.status === 403 || res.status === 429) {
      const retry = res.headers.get("retry-after") ?? "";
      const until = /^\d+$/.test(retry) ? now() + Number(retry) * 1000 : Date.parse(retry);
      blockedUntil = Math.max(blockedUntil, now() + (res.status === 403 ? day : 3600) * 1000, until || 0);
    }
    if (!res.ok) return null;
    const data: { items?: T[] } = await res.json();
    return Array.isArray(data?.items) ? data.items : null;
  }

  async function lookup(query: Query): Promise<Matches> {
    const signal = AbortSignal.timeout(6000);
    try {
      let ids: string[];
      if (typeof query === "string") {
        const hits = await get<{ id?: { videoId?: unknown } }>("search", {
          part: "snippet", type: "video", videoEmbeddable: "true", videoSyndicated: "true",
          videoDuration: "short", maxResults: String(batchSize), q: query, fields: "items(id/videoId)"
        }, signal);
        ids = [...new Set(hits?.map(hit => hit?.id?.videoId).filter(validId))].slice(0, batchSize);
      } else {
        ids = query;
      }
      if (!ids.length) return null;
      const details = await get<Video>("videos", {
        id: ids.join(","), part: "snippet,contentDetails,status",
        fields: "items(id,snippet(title,publishedAt,channelTitle,liveBroadcastContent),contentDetails/duration,status(embeddable,privacyStatus,uploadStatus))"
      }, signal);
      const byId = new Map(details?.map(row => [row?.id, row]));
      const checked: Candidate[] = [];
      for (const id of ids) {
        const row = byId.get(id);
        const match = row && candidate(row);
        if (match) checked.push(match);
      }
      return checked.length ? checked : null;
    } catch {
      return null;
    }
  }

  return async query => {
    const time = now();
    if (typeof query !== "string" && !Array.isArray(query)) {
      // Share concurrent clicks only. Recheck availability on the next click.
      const { curatedId } = query;
      if (!key || time < blockedUntil || !validId(curatedId)) return null;
      const current = pending.get(curatedId);
      if (current) return current;
      const result = lookup([curatedId]).finally(() => pending.delete(curatedId));
      pending.set(curatedId, result);
      return result;
    }
    const recent = typeof query === "string" ? searches : batches;
    const cacheKey = typeof query === "string" ? query : query.join(",");
    for (const [k, v] of recent) if (v.expires <= time) recent.delete(k);
    const hit = recent.get(cacheKey);
    if (hit) return hit.result;
    if (!key || time < blockedUntil || recent.size >= 90) return null;
    const result = lookup(query);
    recent.set(cacheKey, { expires: time + day * 1000, result });
    return result;
  };
}
