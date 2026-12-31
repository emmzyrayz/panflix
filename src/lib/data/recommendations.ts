import type { Details, Entry, Media } from "./tmdb";

type Results = { results?: Entry[]; cast?: Entry[]; crew?: Entry[] };
type Load = (path: string, params: Record<string, string | number>) => Promise<Results | null>;

function positive(id?: number): id is number {
  return Number.isSafeInteger(id) && Number(id) > 0;
}

function ids(items: { id?: number }[] = []) {
  return [...new Set(items.map(item => item.id).filter(positive))];
}

function firstYear(row: Entry) {
  return Number(row.first_air_date?.match(/^\d{4}/)?.[0]) || 0;
}

// Mix both IDs into a stable fraction. Equal-era titles still get different
// candidates, independent of provider order, request timing and server process.
function seriesScore(source: Entry, row: Entry) {
  const pair = Math.imul(source.id, 0x9e3779b1) ^ row.id;
  const mixed = Math.imul(pair ^ (pair >>> 16), 0x85ebca6b);
  const variety = (Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35) >>> 0) / 2 ** 32;
  const year = firstYear(source);
  const other = firstYear(row);
  const proximity = year && other ? 5 / (5 + Math.abs(year - other)) : 0;
  return variety + proximity + (row.poster_path ? 0.35 : 0);
}

export async function recommendations(data: Details, media: Media, load: Load) {
  const local = data.origin_country?.includes("NG") ||
    data.production_countries?.some(c => c.iso_3166_1 === "NG" || c.name === "Nigeria");
  const series = local && media === "tv";
  const genres = data.genre_ids?.length ? data.genre_ids : ids(data.genres);
  const picks = new Map<number, { row: Entry; relevance: number; credits: Set<string>; score: number }>();

  function add(rows: Entry[] = [], fromNigeria = false, credit?: string) {
    for (const row of rows) {
      if (!positive(row.id) || row.adult || row.id === data.id || (row.media_type && row.media_type !== media)) continue;
      if (!(media === "movie" ? row.title : row.name)?.trim()) continue;
      // Movie lists often omit country. Only a country-filtered movie query
      // can supply that missing evidence. TV results must explicitly list NG.
      const scopedMovie = media === "movie" && fromNigeria && !row.origin_country?.length;
      if (local && !scopedMovie && !row.origin_country?.includes("NG")) continue;
      const candidateGenres = row.genre_ids ?? ids(row.genres);
      const shared = genres.filter(id => candidateGenres.includes(id)).length;
      if (series && genres.length && !shared) continue;
      const language = data.original_language && row.original_language === data.original_language;
      const relevance = shared * 2 + (language ? 1 : 0);
      const pick = picks.get(row.id) ?? {
        row, relevance, credits: new Set<string>(), score: series ? seriesScore(data, row) : 0
      };
      pick.relevance = Math.max(pick.relevance, relevance);
      if (credit) pick.credits.add(credit);
      picks.set(row.id, pick);
    }
  }

  add(data.recommendations?.results);
  add(data.similar?.results);
  const discover = "discover/" + media;
  if (local) {
    const people = ids([
      ...(data.created_by ?? []), ...(data.credits?.crew?.filter(p => p.job === "Director") ?? []),
      ...(data.credits?.cast ?? []).slice(0, 4)
    ]).slice(0, 6);
    const companies = ids(data.production_companies).slice(0, 3);
    const nigeria = (filters: Record<string, string | number> = {}) => load(discover, {
      include_adult: "false", with_origin_country: "NG", ...filters
    }).catch(() => null);
    const filters: Record<string, string> = {};
    if (genres.length) filters.with_genres = genres.slice(0, 3).join("|");
    const language = data.original_language;
    const targeted = language && language !== "en" ? {...filters, with_original_language: language}
      : !series && genres.length ? filters : null;

    // Two shared, cacheable TV pages give each series a choice beyond the
    // most popular ten. Non-English shows also get a language-specific pool.
    // TV discovery lacks with_people, so use one creator or lead's TV credits.
    const [popular, related, secondPage, studio, person] = await Promise.all([
      nigeria(series ? filters : {}),
      targeted ? nigeria(targeted) : null,
      series ? nigeria({...filters, page: 2}) : null,
      companies.length ? nigeria({with_companies: companies.join("|")}) : null,
      !people.length ? null : media === "movie" ? nigeria({with_people: people.join("|")}) :
        load("person/" + people[0] + "/tv_credits", {}).catch(() => null)
    ]);
    add(related?.results, true);
    add(popular?.results, true);
    add(secondPage?.results, true);
    add(studio?.results, true, "studio");
    add(person?.results, true, "person");
    add(person?.cast, false, "person");
    add(person?.crew, false, "person");
  }
  if (!local && !picks.size && genres[0]) {
    const related = await load(discover, {with_genres: genres[0], include_adult: "false"}).catch(() => null);
    add(related?.results);
  }
  const ordered = Array.from(picks.values());
  if (local) ordered.sort((a, b) => b.relevance - a.relevance || b.credits.size - a.credits.size ||
    b.score - a.score || (series ? a.row.id - b.row.id : 0));
  return ordered.slice(0, 10).map(pick => pick.row);
}
