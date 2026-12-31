// The resolver accepts only normalized TMDB metadata, never a client-supplied query.
export type Source = { name: string; year: number; videos: unknown };
type Search = (query: string) => Promise<string | null>;

function validId(id: unknown): id is string {
  return typeof id === "string" && /^[\w-]{11}$/.test(id);
}

export async function resolveTrailer(source: Source, search?: Search) {
  const { videos, name, year } = source;
  if (!Array.isArray(videos)) return null;
  const candidates = videos.filter(v => v?.site === "YouTube");
  for (const type of ["Trailer", "Teaser"]) {
    const pick = candidates.find(v => v.type === type && v.official === true && validId(v.key));
    if (pick) return pick.key as string;
  }
  // Any YouTube entry blocks a quota-consuming search, even a clip or a broken ID.
  if (candidates.length || !search || !name || !year ||
      videos.some(v => !v || typeof v.site !== "string")) return null;
  const id = await search(name + " " + year + " official trailer");
  return validId(id) ? id : null;
}

export const day = 86400;

// Next Data Cache persists results across requests. This layer also collapses
// concurrent misses and bounds distinct upstream requests per warm process.
export function youtubeLookup(key: string, request: typeof fetch, now = Date.now) {
  const recent = new Map<string, { expires: number; result: Promise<string | null> }>();
  let blockedUntil = 0;
  async function lookup(query: string) {
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.search = new URLSearchParams({
      part: "snippet", type: "video", videoEmbeddable: "true", videoSyndicated: "true",
      maxResults: "3", q: query
    }).toString();
    try {
      const res = await request(url, {
        headers: { "x-goog-api-key": key }, cache: "no-store", redirect: "error",
        signal: AbortSignal.timeout(6000)
      });
      if (res.status === 403 || res.status === 429) {
        const retry = res.headers.get("retry-after") ?? "";
        const until = /^\d+$/.test(retry) ? now() + Number(retry) * 1000 : Date.parse(retry);
        blockedUntil = Math.max(blockedUntil, now() + (res.status === 403 ? day : 3600) * 1000, until || 0);
      }
      if (!res.ok) return null;
      const data: { items?: { id?: { videoId?: unknown } }[] } = await res.json();
      return data.items?.map(item => item.id?.videoId).find(validId) ?? null;
    } catch {
      return null;
    }
  }
  return async (query: string) => {
    const time = now();
    for (const [k, v] of recent) if (v.expires <= time) recent.delete(k);
    const hit = recent.get(query);
    if (hit) return hit.result;
    if (!key || time < blockedUntil || recent.size >= 90) return null;
    const result = lookup(query);
    recent.set(query, { expires: time + day * 1000, result });
    return result;
  };
}
