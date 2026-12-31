import "server-only";

import { recommendations } from "./recommendations";
import { remoteSlug, type Card, type FeatureTitle } from "./provider";

export function hasTMDB() {
  return Boolean(process.env.TMDB_API_READ_TOKEN?.trim());
}

export type Media = "movie" | "tv";
type Params = Record<string, string | number>;
export type Entry = {
  origin_country?: string[]; original_language?: string;
  id: number; media_type?: string; adult?: boolean; title?: string; name?: string;
  release_date?: string; first_air_date?: string; vote_average?: number;
  overview?: string; poster_path?: string | null; backdrop_path?: string | null;
  genre_ids?: number[]; genres?: { id: number; name: string }[];
};
type Page = { results: Entry[]; total_pages: number };
type Season = { season_number: number; name: string; episode_count: number };
type Episode = { episode_number: number; name: string; overview: string };
type Person = { id?: number; name: string; job?: string; character?: string; profile_path?: string | null };
export type Details = Entry & {
  credits?: { cast?: Person[]; crew?: Person[] };
  created_by?: Person[]; seasons?: Season[]; runtime?: number; vote_count?: number;
  external_ids?: { imdb_id?: string }; recommendations?: Page; similar?: Page;
  budget?: number; revenue?: number; status?: string;
  production_countries?: {iso_3166_1?: string; name: string}[]; networks?: {name: string}[];
  production_companies?: {id?: number; name: string}[];
  number_of_episodes?: number; number_of_seasons?: number;
};

let resumeAt = 0;

// All paths and credentials are server-owned. Never pass upstream errors to the browser.
async function get<T>(path: string, params: Params = {}, seconds = 3600): Promise<T | null> {
  const token = process.env.TMDB_API_READ_TOKEN?.trim();
  if (!token || Date.now() < resumeAt) throw new Error("Catalog temporarily unavailable");
  const url = new URL("https://api.themoviedb.org/3/" + path);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  const response = await fetch(url, {
    headers: { Authorization: "Bearer " + token },
    next: { revalidate: seconds }, signal: AbortSignal.timeout(8000), redirect: "error"
  });
  if (response.status === 404) return null;
  if (response.status === 429) {
    const retry = response.headers.get("retry-after") ?? "";
    const until = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
    resumeAt = Math.max(resumeAt, Date.now() + 1000, until || Date.now() + 60000);
  }
  if (!response.ok) throw new Error("Catalog temporarily unavailable");
  return response.json() as Promise<T>;
}

function mediaFor(slug: string) {
  if (!remoteSlug(slug)) return null;
  const [type, id] = slug.split("-");
  return { media: type as Media, id: Number(id), path: type + "/" + id };
}

function image(path: string | undefined | null) {
  return path && /^\/[\w-]+\.(jpg|png|webp)$/i.test(path) ? path : undefined;
}

function card(row: Entry, media: Media): Card {
  const movie = media === "movie";
  return {
    slug: media + "-" + row.id, kind: movie ? "Movie" : "Series",
    name: (movie ? row.title : row.name) || "Untitled",
    year: Number((movie ? row.release_date : row.first_air_date)?.slice(0, 4)) || 0,
    poster: image(row.poster_path)
  };
}

function feature(row: Entry, media: Media, genres: string[]): FeatureTitle {
  return { ...card(row, media), backdrop: image(row.backdrop_path), genres,
    score: row.vote_average ?? 0, summary: row.overview || "" };
}

function visible(row: Entry) {
  return !row.adult && Number.isSafeInteger(row.id) && row.id > 0;
}

// Match the existing navigation labels across TMDB's separate movie and TV taxonomies.
const labels: Record<string, string> = {
  "Science Fiction": "Sci-Fi", "Sci-Fi & Fantasy": "Sci-Fi", "Action & Adventure": "Action"
};

async function genreMap(media: Media) {
  const data = await get<{ genres: { id: number; name: string }[] }>("genre/" + media + "/list", {}, 86400);
  return new Map(data?.genres.map(g => [g.id, labels[g.name] ?? g.name]));
}

export const collections = {
  trending: "Trending now", popular: "Popular movies", series: "Popular series",
  top_rated: "Top rated", upcoming: "Upcoming movies", now_playing: "Now playing"
};

type Collection = keyof typeof collections;

function listPath(media: Media, list: Collection) {
  return list === "trending" ? "trending/" + media + "/week" :
    media + "/" + (list === "series" ? "popular" : list);
}

export async function homeCatalog() {
  const names = Object.keys(collections) as Collection[];
  const [movieGenres, tvGenres, ...pages] = await Promise.all([
    genreMap("movie"), genreMap("tv"),
    ...names.map(name => get<Page>(name === "trending" ? "trending/all/week" :
      listPath(name === "series" ? "tv" : "movie", name)))
  ]);
  const highlights: FeatureTitle[] = [];
  const rails = names.map((list, i) => {
    const items = pages[i]?.results.filter(visible).flatMap(row => {
      const media = list === "trending" ? row.media_type : list === "series" ? "tv" : "movie";
      if (media !== "movie" && media !== "tv") return [];
      if (list === "trending" && highlights.length < 4 && image(row.backdrop_path)) {
        const genres = media === "movie" ? movieGenres : tvGenres;
        highlights.push(feature(row, media, (row.genre_ids ?? []).flatMap(id => genres.get(id) ?? [])));
      }
      return [card(row, media)];
    }).slice(0, 10) ?? [];
    return { name: collections[list], list, items };
  });
  return { highlights, rails };
}

export type Query = { [key: string]: string | string[] | undefined };

export async function searchCatalog(params: Query) {
  const field = (k: string) => typeof params[k] === "string" ? params[k].trim().slice(0, 100) : "";
  const query = field("q");
  const list = !query && Object.hasOwn(collections, field("list")) ? field("list") as Collection : undefined;
  const kind = field("type");
  const page = Math.max(1, Math.min(500, Math.trunc(Number(field("page"))) || 1));
  const [movie, tv] = await Promise.all([genreMap("movie"), genreMap("tv")]);
  const genres = [...new Set([...movie.values(), ...tv.values()])].sort();
  const genre = genres.includes(field("genre")) ? field("genre") : "";
  const media: Media[] = kind === "Movie" ? ["movie"] : kind === "Series" ? ["tv"] :
    list === "series" ? ["tv"] : list && !["top_rated","trending"].includes(list) ? ["movie"] : ["movie","tv"];

  const pages = await Promise.all(media.map(async type => {
    const map = type === "movie" ? movie : tv;
    const id = [...map].find(([, label]) => label === genre)?.[0];
    if (genre && !id) return null;
    const args: Params = { page };
    let path = listPath(type, list ?? "popular");
    if (query) {
      path = "search/" + type;
      args.query = query;
      args.include_adult = "false";
    } else if (id && !list) {
      path = "discover/" + type;
      args.with_genres = id;
      args.include_adult = "false";
    }
    const data = await get<Page>(path, args, query ? 900 : 3600);
    if (!data) return null;
    return {
      items: data.results.filter(row => visible(row) && (!id || row.genre_ids?.includes(id))).map(row => card(row, type)),
      more: page < Math.min(data.total_pages, 500)
    };
  }));
  const items = pages.flatMap(p => p?.items ?? []);
  return { items, genres, page, more: pages.some(p => p?.more), heading: list ? collections[list] : "Search" };
}

async function details(slug: string) {
  const ref = mediaFor(slug);
  if (!ref) return null;
  const data = await get<Details>(ref.path, { append_to_response: "credits,external_ids,recommendations,similar" }, 21600);
  if (!data || !visible(data) || data.id !== ref.id) return null;
  return { ...ref, data };
}

export async function titleDetails(slug: string, requested?: number) {
  const result = await details(slug);
  if (!result) return null;
  const { media, data, path } = result;
  const item = feature(data, media, data.genres?.map(g => g.name) ?? []);
  const seasons = (data.seasons ?? []).filter(s => s.episode_count > 0);
  const season = seasons.find(s => s.season_number === requested) ?? seasons.find(s => s.season_number > 0) ?? seasons[0];
  const [episodes, suggestions] = await Promise.all([
    season && requested !== undefined
      ? get<{ episodes: Episode[] }>(path + "/season/" + season.season_number, {}, 21600).catch(() => null)
      : null,
    recommendations(data, media, (route, params) => get(route, params, 21600))
  ]);
  if (data.runtime) item.length = data.runtime + " min";
  if (data.number_of_seasons) item.length = data.number_of_seasons + (data.number_of_seasons === 1 ? " season" : " seasons");
  const imdb = data.external_ids?.imdb_id;
  return {
    item, votes: data.vote_count ?? 0, seasons, selected: season?.season_number, episodes: episodes?.episodes ?? [],
    budget: data.budget, revenue: data.revenue, status: data.status,
    release: data.release_date || data.first_air_date, language: data.original_language,
    countries: data.production_countries?.map(c => c.name), networks: data.networks?.map(n => n.name),
    episodeCount: data.number_of_episodes,
    imdb: imdb && /^tt\d+$/.test(imdb) ? "https://www.imdb.com/title/" + imdb + "/" : null,
    cast: data.credits?.cast?.slice(0, 10).map(person => ({
      name: person.name, role: person.character, portrait: image(person.profile_path)
    })) ?? [],
    directors: data.credits?.crew?.filter(p => p.job === "Director").map(p => p.name) ?? [],
    creators: data.created_by?.map(p => p.name) ?? [],
    recommendations: suggestions.map(row => card(row, media))
  };
}

export async function trailerSource(slug: string) {
  const result = await details(slug);
  if (!result) return null;
  const {name, year} = card(result.data, result.media);
  // An unavailable TMDB video list must not enable search, but a verified
  // title can still use its independently checked curated ID.
  const videos = await get<{ results: unknown }>(result.path + "/videos", {}, 21600).catch(() => null);
  const {media, data} = result;
  return {
    tmdbId: data.id, name, year, media, videos: videos?.results,
    studios: [...(data.networks ?? []), ...(data.production_companies ?? [])].map(company => company.name),
    people: [...(data.credits?.cast?.slice(0, 6) ?? []), ...(data.created_by ?? []),
      ...(data.credits?.crew?.filter(p => p.job === "Director") ?? [])].map(person => person.name)
  };
}
