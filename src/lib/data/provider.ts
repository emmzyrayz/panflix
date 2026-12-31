export type Kind = "Movie" | "Series";
export type Genre = "Action" | "Drama" | "Sci-Fi" | "Thriller" | "Comedy" | "Fantasy" | "Adventure" | "Romance";
export type Card = {
  slug: string;
  name: string;
  year: number;
  kind: Kind;
  poster?: string;
};
export type FeatureTitle = Card & {
  score: number;
  genres: string[];
  summary: string;
  backdrop?: string;
  length?: string;
};
export type Title = FeatureTitle & ({ kind: "Movie"; runtime: string } | { kind: "Series"; seasons: string[][] });

export function remoteSlug(slug: string) {
  return /^(movie|tv)-[1-9]\d{0,9}$/.test(slug);
}

export interface CatalogProvider {
  list(): readonly Title[];
  find(slug: string): Title | undefined;
  search(filters: { query?: string; genre?: string; kind?: string }): Title[];
}

const fixtures: Title[] = [
  {
    slug: "redline", name: "Redline", year: 2026, score: 8.5, genres: ["Action", "Drama"],
    kind: "Movie", runtime: "2h 08m",
    summary: "A rookie driver has one race to save her team and a teammate determined to take the win."
  },
  {
    slug: "the-hollow", name: "The Hollow", year: 2025, score: 8.8, genres: ["Thriller", "Drama"],
    kind: "Series", seasons: [["The trail", "Dead air", "Beyond the ridge"], ["The lookout", "Floodwater", "A way out"]],
    summary: "A ranger finds a trail of fresh footprints leading to a village that disappeared thirty years ago."
  },
  {
    slug: "night-shift", name: "Night Shift", year: 2026, score: 8.2, genres: ["Thriller", "Action"],
    kind: "Movie", runtime: "1h 52m",
    summary: "A Tokyo courier picks up the wrong package and has until sunrise to make a dangerous exchange."
  },
  {
    slug: "solstice", name: "Solstice", year: 2024, score: 8.1, genres: ["Drama", "Romance"],
    kind: "Movie", runtime: "1h 46m",
    summary: "On the longest day of summer, a violinist comes home to sell the family farm and finds an old friend waiting."
  },
  {
    slug: "deep-blue", name: "Deep Blue", year: 2025, score: 9.1, genres: ["Adventure", "Drama"],
    kind: "Series", seasons: [["The reef", "Whale road", "Open water", "The deep"]],
    summary: "A small research crew follows a pod of whales across the Pacific, recording a song that changes with every mile."
  },
  {
    slug: "ash-and-iron", name: "Ash & Iron", year: 2026, score: 8.6, genres: ["Fantasy", "Action"],
    kind: "Series", seasons: [["Oathbreaker", "The forge", "Old blood"], ["Exile", "At the gate", "The crown"]],
    summary: "A fallen knight must bring a young heir home across the mountains before winter seals the pass."
  },
  {
    slug: "afterglow", name: "Afterglow", year: 2025, score: 7.9, genres: ["Romance", "Drama"],
    kind: "Movie", runtime: "1h 38m",
    summary: "Two former lovers stranded by a missed ferry have one evening to decide what still matters."
  },
  {
    slug: "orbit", name: "Orbit", year: 2026, score: 8.7, genres: ["Sci-Fi", "Adventure"],
    kind: "Movie", runtime: "2h 14m",
    summary: "Stranded beyond Earth’s orbit, an astronaut follows a mysterious signal that could be her only way home."
  },
  {
    slug: "the-heist", name: "The Heist", year: 2025, score: 8.3, genres: ["Action", "Comedy"],
    kind: "Series", seasons: [["The invitation", "Night deposit", "The vault", "Loose change"]],
    summary: "A crew of retired thieves reunites to rob the bank that lost their pensions."
  },
  {
    slug: "the-crossing", name: "The Crossing", year: 2024, score: 7.8, genres: ["Adventure", "Drama"],
    kind: "Movie", runtime: "2h 02m",
    summary: "A reluctant guide leads a caravan across the desert, following a map drawn from memory."
  },
  {
    slug: "static", name: "Static", year: 2026, score: 8.9, genres: ["Sci-Fi", "Thriller"],
    kind: "Series", seasons: [["The relay", "Feedback", "White noise"], ["Blackout", "Interference", "The source"]],
    summary: "An engineer intercepts a broadcast from tomorrow and recognizes her own voice calling for help."
  },
  {
    slug: "snowfall", name: "Snowfall", year: 2023, score: 7.7, genres: ["Thriller", "Adventure"],
    kind: "Movie", runtime: "1h 55m",
    summary: "A rescue pilot hears a distress call just as a storm closes in on the last clear landing site."
  },
  {
    slug: "mango-season", name: "Mango Season", year: 2025, score: 8.4, genres: ["Comedy", "Drama"],
    kind: "Series", seasons: [["Market day", "The long way", "Homecoming"]],
    summary: "Two sisters borrow their aunt’s convertible for a trip across Lagos on the hottest weekend of the year."
  },
  {
    slug: "beneath", name: "Beneath", year: 2024, score: 8.2, genres: ["Thriller", "Fantasy"],
    kind: "Series", seasons: [["The caretaker", "The locked room", "The visitor"]],
    summary: "A new caretaker discovers that every room in a remote manor has a twin beneath the floorboards."
  },
  {
    slug: "echo-park", name: "Echo Park", year: 2025, score: 8.0, genres: ["Drama", "Romance"],
    kind: "Movie", runtime: "1h 51m",
    summary: "A guitarist takes a last-minute gig at the club where his band broke up a decade earlier."
  },
  {
    slug: "paper-moon", name: "Paper Moon", year: 2026, score: 8.9, genres: ["Fantasy", "Adventure"],
    kind: "Series", seasons: [["The red scarf", "Cloud city", "The lantern festival"]],
    summary: "A girl and her cat sail a paper boat into the sky to return the moon to its rightful place."
  }
];

export const catalog: CatalogProvider = {
  list: () => fixtures,
  find: slug => fixtures.find(item => item.slug === slug),
  search: ({ query = "", genre, kind }) => fixtures.filter(item =>
    (!kind || item.kind === kind) &&
    (!genre || item.genres.some(value => value === genre)) &&
    [item.name, ...item.genres].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  )
};

export const genres = [...new Set(fixtures.flatMap(item => item.genres))].sort();
export const featured = ["orbit", "redline", "the-hollow", "night-shift"];
export const trending = fixtures.slice(0, 10);
export const previewLength = 30;

export function duration(item: Title) {
  if (item.kind === "Movie") return item.runtime;
  return item.seasons.length === 1 ? "1 season" : item.seasons.length + " seasons";
}

export function episodeName(item: Title, season: number, episode: number) {
  return item.kind === "Series" ? item.seasons[season - 1]?.[episode - 1] : undefined;
}
