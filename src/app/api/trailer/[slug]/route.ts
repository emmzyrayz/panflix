import "server-only";
import { unstable_cache } from "next/cache";
import { hasTMDB, trailerSource } from "@/lib/data/tmdb";
import { day, resolveTrailer, youtubeLookup, type Lookup } from "@/lib/data/trailers";

function createLookup(apiKey: string): Lookup {
  const direct = youtubeLookup(apiKey, fetch);
  const cached = unstable_cache(direct, ["panflix-youtube-v2"], { revalidate: day });
  return query => typeof query === "string" || Array.isArray(query) ? cached(query) : direct(query);
}

const key = process.env.YOUTUBE_API_KEY?.trim();
const fallback = key ? createLookup(key) : undefined;

export async function POST(request: Request, { params }: { params: Promise<{slug: string}> }) {
  // Next may normalize the internal request URL to localhost. Compare the
  // browser's Origin against the actual request Host, including its port.
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const site = request.headers.get("sec-fetch-site");
  if (!host || (origin !== "https://" + host && origin !== "http://" + host) ||
      (site && site !== "same-origin") || request.headers.get("x-panflix") !== "trailer") {
    return Response.json({ id: null }, { status: 403 });
  }
  let id: string | null = null;
  try {
    const source = hasTMDB() && await trailerSource((await params).slug);
    if (source) id = await resolveTrailer(source, fallback);
  } catch {
    // An upstream failure isn't evidence that TMDB has no video.
  }
  return Response.json({ id }, { headers: { "Cache-Control": "private, no-store" } });
}
