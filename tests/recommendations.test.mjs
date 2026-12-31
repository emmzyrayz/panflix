import test from "node:test";
import assert from "node:assert/strict";
import { recommendations } from "../src/lib/data/recommendations.ts";

const show = (id, country, genre_ids = []) => ({
  id, name: "Show " + id, original_language: "en", origin_country: [country], genre_ids
});
const film = (id, genre_ids = [], original_language = "en") => ({
  id, title: "Film " + id, genre_ids, original_language
});
const ids = rows => rows.map(row => row.id);
const wura = { ...show(245045, "NG"), genres: [], production_countries: [],
  recommendations: { results: Array.from({length:20}, (_, i) => show(i+1, "US")) } };

// Both groups previously got the same ten IDs within their group. Give every
// source the very same pool, so excluding the current show cannot explain a pass.
const collisions = [
  { group:"drama", genres:[18], series:[
    [131584, "King of Boys: The Return of the King", 2021],
    [273350, "Life and Dirt", 2024],
    [305098, "Things Fall Apart", 1987],
    [133762, "The Smart Money Woman", 2020]
  ] },
  { group:"missing genres", genres:[], series:[
    [298163, "Doctors' Quarters", 2005],
    [245045, "Wura", 2023],
    [262412, "Abattoir", 2020],
    [279349, "Roses and Ivy", 2024]
  ] }
];

for (const {group, genres, series} of collisions) {
  test("previously identical Nollywood lists have distinct membership and repeatable order • " + group, async () => {
    const sets = new Set();
    const pool = Array.from({length:40}, (_, i) => ({
      ...show(1000 + i, "NG", i % 4 === 0 ? [35] : [18]),
      first_air_date: (1985 + i) + "-01-01"
    }));
    for (const [id, name, year] of series) {
      const source = {...wura, id, name, genres:genres.map(id => ({id})), first_air_date:year+"-01-01"};
      const calls = [];
      const load = reverse => async (path, params) => {
        calls.push([path,params]);
        const start = params.page === 2 ? 20 : 0;
        const rows = pool.slice(start,start+20);
        rows.push(source, pool[1], show(2000,"GH",[18]), show(2001,"US",[18]));
        return {results:reverse ? rows.reverse() : rows};
      };
      const picks = await recommendations(source,"tv",load(false));
      const replay = await recommendations(source,"tv",load(true));
      assert.deepEqual(ids(replay),ids(picks),name);
      assert.equal(picks.length,10,name);
      assert.equal(new Set(ids(picks)).size,10,name);
      assert(picks.every(r => r.id !== id && r.origin_country.includes("NG")),name);
      assert(picks.some(r => r.id >= 1020),name+" uses the second page");
      if (genres.length) assert(picks.every(r => r.genre_ids.includes(18)),name);
      assert(calls.every(([path,p]) => path === "discover/tv" && p.with_origin_country === "NG"
        && p.with_genres === (genres.length ? "18" : undefined)));
      sets.add(ids(picks).sort((a,b) => a-b).join(","));
    }
    assert.equal(sets.size,series.length,"changing only the order is insufficient");
  });
}

test("title ID breaks ties even with no dates, genres, cast or studios", async () => {
  const pool = Array.from({length:20}, (_, i) => show(500+i, "NG"));
  const sets = new Set();
  for (const {series} of collisions) {
    for (const [id] of series) {
      const picks = await recommendations({...wura,id},"tv",async () => ({results:pool}));
      assert.equal(picks.length,10);
      sets.add(ids(picks).sort().join(","));
    }
  }
  assert.equal(sets.size,8);
});

test("release era favors nearby premieres when other signals tie", async () => {
  const pool = Array.from({length:30}, (_, i) => ({
    ...show(i+100, "NG", [18]), first_air_date: i % 2 ? "1987-01-01" : "2024-01-01"
  }));
  for (const year of [1987,2024]) {
    const source = {...wura,first_air_date:year+"-01-01",genres:[{id:18}]};
    const picks = await recommendations(source,"tv",async () => ({results:pool}));
    assert(picks.filter(r=>r.first_air_date.startsWith(String(year))).length >= 8);
  }
});

test("an empty Nigerian catalog never triggers unscoped genre discovery", async () => {
  const calls = [];
  const picks = await recommendations({...wura, genres:[{id:18}]},"tv",async (_, params) => {
    calls.push(params);
    if (params.page === 2) throw Error("429");
    return {results:[show(32,"ZA",[18]),show(33,"NG",[35])]};
  });
  assert.deepEqual(picks, []);
  assert.equal(calls.length,2);
  assert(calls.every(p => p.with_origin_country === "NG"));
});

test("Wura never fills a short Nigerian list with foreign or unverified shows", async () => {
  const calls = [];
  const picks = await recommendations(wura, "tv", async (path, params) => {
    calls.push([path, params]);
    return {results:[wura, show(248509, "NG"), show(248509, "NG"), show(217460, "NG"),
      {...show(300, "NG"), adult:true}, {...show(301, "NG"), media_type:"movie"},
      show(-1, "NG"), {id:12}, show(302, "US"), {id:303,name:"Unknown"}, show(304,"GH")]};
  });
  const filters = {include_adult:"false", with_origin_country:"NG"};
  assert.deepEqual(calls, [["discover/tv", filters], ["discover/tv", {...filters,page:2}]]);
  assert.deepEqual(ids(picks).sort(), [217460,248509]);
});

test("Dwindle uses origin and shared people when production countries and genres are empty", async () => {
  const calls = [];
  const picks = await recommendations({
    ...film(1007834), origin_country:["NG"], production_countries:[], genres:[],
    credits: {cast:[{id:1},{id:2}], crew:[{id:3, job:"Director"},{id:4, job:"Editor"}]},
    recommendations:{results:[film(10),film(11)]}
  }, "movie", async (path, params) => {
    calls.push([path,params]);
    return {results:params.with_people ? [film(12)] : [film(11),film(13)]};
  });
  assert.equal(calls.length, 2);
  assert(calls.every(([path,p]) => path === "discover/movie" && p.with_origin_country === "NG"));
  assert.equal(calls[1][1].with_people, "3|1|2");
  assert.deepEqual(ids(picks), [12,11,13]);
});

test("movie discovery keeps Nigerian provenance and ranks genre, language and shared studios", async () => {
  const calls = [];
  const picks = await recommendations({
    ...film(1), production_countries:[{iso_3166_1:"NG"}], production_companies:[{id:30}],
    genres:[{id:35},{id:14}], recommendations:{results:[film(2,[35,14]),film(3,[35])]}
  }, "movie", async (path, params) => {
    calls.push(params);
    if (params.with_companies) return {results:[film(6,[35])]};
    if (params.with_genres) return {results:[film(3,[35]),film(4,[35,14]),film(5,[35],"yo")]};
    return {results:[film(7)]};
  });
  assert.equal(calls.length, 3);
  assert.equal(calls[1].with_genres, "35|14");
  assert.equal(calls[2].with_companies, "30");
  assert.deepEqual(ids(picks), [4,6,3,5,7]);
});

test("Igbo-language dramas can surface beyond the first page of popular Nigerian movies", async () => {
  const source = {...film(1210724, [], "ig"), origin_country:["NG"], genres:[{id:18}]};
  const picks = await recommendations(source, "movie", async (_, params) => {
    const localDrama = params.with_original_language === "ig" && params.with_genres === "18";
    return {results: localDrama ? [film(2,[18],"ig")] : [film(3,[18])]};
  });
  assert.deepEqual(ids(picks), [2,3]);
});

test("TV credits boost related shows without admitting foreign or off-genre titles", async () => {
  const calls = [];
  const picks = await recommendations({
    ...wura, created_by:[{id:33}], genres:[{id:18}],
    similar:{results:[show(30,"GH"),show(31,"NG",[18])]}
  }, "tv", async (path, params) => {
    calls.push([path,params]);
    if (path.startsWith("person/")) return {cast:[show(32,"NG",[18])],crew:[show(33,"ZA",[18]),show(35,"NG",[35])]};
    return {results:[show(34,"NG",[18]),show(36,"NG")]};
  });
  assert.equal(calls[2][0], "person/33/tv_credits");
  assert.equal(picks[0].id, 32);
  assert.deepEqual(ids(picks).sort(), [31,32,34]);
});

test("discovery outages preserve good TMDB suggestions and do not prevent rendering", async () => {
  const source = {...wura,similar:{results:[show(40,"NG")]}};
  const picks = await recommendations(source, "tv", async () => { throw Error("429"); });
  assert.deepEqual(ids(picks), [40]);
});

test("non-Nigerian titles keep provider order, with genre discovery only for empty lists", async () => {
  const calls = [];
  const load = async (path,params) => {
    calls.push([path,params]);
    return {results:[show(5,"US")]};
  };
  const source = {...show(1,"GB"), genres:[{id:18}]};
  const picks = await recommendations({...source,
    recommendations:{results:[show(2,"US"),show(3,"NG",[18])]},
    similar:{results:[show(1,"GB"),show(2,"US"),show(4,"ZA")]}}, "tv", load);
  assert.deepEqual(ids(picks), [2,3,4]);
  assert.deepEqual(calls, []);
  assert.deepEqual(ids(await recommendations(source, "tv", load)), [5]);
  assert.deepEqual(calls, [["discover/tv",{with_genres:18,include_adult:"false"}]]);
});
