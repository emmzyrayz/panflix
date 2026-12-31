import type { Details, Entry, Media } from "./tmdb";

type Results = { results?: Entry[]; cast?: Entry[]; crew?: Entry[] };
type Load = (path: string, params: Record<string, string | number>) => Promise<Results | null>;

const africa = new Set((
  "DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML " +
  "MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW EH"
).split(" "));

function positive(id?: number): id is number {
  return Number.isSafeInteger(id) && Number(id) > 0;
}

function ids(items: { id?: number }[] = []) {
  return [...new Set(items.map(item => item.id).filter(positive))];
}

function region(row: Entry, fromNigeria: boolean) {
  const countries = row.origin_country ?? [];
  if (countries.includes("NG") || (fromNigeria && !countries.length)) return 2;
  return countries.some(c => africa.has(c)) ? 1 : 0;
}

export async function recommendations(data: Details, media: Media, load: Load) {
  const local = data.origin_country?.includes("NG") ||
    data.production_countries?.some(c => c.iso_3166_1 === "NG" || c.name === "Nigeria");
  const genres = ids(data.genres);
  const picks = new Map<number, { row: Entry; region: number; relevance: number; credits: Set<string> }>();

  function add(rows: Entry[] = [], fromNigeria = false, credit?: string) {
    for (const row of rows) {
      if (!positive(row.id) || row.adult || row.id === data.id || (row.media_type && row.media_type !== media)) continue;
      if (!(media === "movie" ? row.title : row.name)?.trim()) continue;
      const shared = genres.filter(id => row.genre_ids?.includes(id)).length;
      const language = data.original_language && row.original_language === data.original_language;
      const relevance = shared * 2 + (language ? 1 : 0);
      const area = region(row, fromNigeria);
      const pick = picks.get(row.id) ?? { row, region: area, relevance, credits: new Set<string>() };
      // Movie list entries usually omit origin_country. Preserve evidence from
      // NG discovery even when the same ID appeared earlier in a generic list.
      pick.region = Math.max(pick.region, area);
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
    const nigeria = (filters: Record<string, string> = {}) => load(discover, {
      include_adult: "false", with_origin_country: "NG", ...filters
    }).catch(() => null);
    const filters: Record<string, string> = {};
    if (genres.length) filters.with_genres = genres.slice(0, 3).join("|");
    // English already dominates the popular pool. Surface smaller language
    // catalogs explicitly without excluding broader Nigerian matches.
    if (data.original_language && data.original_language !== "en") {
      filters.with_original_language = data.original_language;
    }

    // At most four cached lookups per title, never a details request per card.
    // TV discovery lacks with_people, so use one creator or lead's TV credits.
    const [popular, related, studio, person] = await Promise.all([
      nigeria(),
      Object.keys(filters).length ? nigeria(filters) : null,
      companies.length ? nigeria({with_companies: companies.join("|")}) : null,
      !people.length ? null : media === "movie" ? nigeria({with_people: people.join("|")}) :
        load("person/" + people[0] + "/tv_credits", {}).catch(() => null)
    ]);
    add(related?.results, true);
    add(popular?.results, true);
    add(studio?.results, true, "studio");
    add(person?.results, true, "person");
    add(person?.cast, false, "person");
    add(person?.crew, false, "person");
  }
  if (!picks.size && genres[0]) {
    const related = await load(discover, {with_genres: genres[0], include_adult: "false"}).catch(() => null);
    add(related?.results);
  }
  const ordered = Array.from(picks.values());
  // Stable ties retain TMDB's original recommendation order.
  if (local) ordered.sort((a, b) => b.region - a.region || b.relevance - a.relevance || b.credits.size - a.credits.size);
  return ordered.slice(0, 10).map(pick => pick.row);
}
