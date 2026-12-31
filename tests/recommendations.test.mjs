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

test("Wura gets Nigerian series ahead of a full generic rail even without genres or credits", async () => {
  const calls = [];
  const picks = await recommendations(wura, "tv", async (path, params) => {
    calls.push([path, params]);
    return {results:[wura, show(248509, "NG"), show(248509, "NG"), show(217460, "NG"),
      {...show(300, "NG"), adult:true}, {...show(301, "NG"), media_type:"movie"},
      show(-1, "NG"), {id:12}, show(302, "US")]};
  });
  assert.deepEqual(calls, [["discover/tv", {include_adult:"false", with_origin_country:"NG"}]]);
  assert.deepEqual(ids(picks), [248509,217460,1,2,3,4,5,6,7,8]);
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
  assert.deepEqual(ids(picks), [12,11,13,10]);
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
  assert.deepEqual(ids(picks), [4,6,3,5,7,2]);
});

test("Igbo-language dramas can surface beyond the first page of popular Nigerian movies", async () => {
  const source = {...film(1210724, [], "ig"), origin_country:["NG"], genres:[{id:18}]};
  const picks = await recommendations(source, "movie", async (_, params) => {
    const localDrama = params.with_original_language === "ig" && params.with_genres === "18";
    return {results: localDrama ? [film(2,[18],"ig")] : [film(3,[18])]};
  });
  assert.deepEqual(ids(picks), [2,3]);
});

test("TV credits boost related shows and African series fill before international results", async () => {
  const calls = [];
  const picks = await recommendations({
    ...wura, created_by:[{id:33}], genres:[{id:18}],
    similar:{results:[show(30,"GH"),show(31,"NG",[18])]}
  }, "tv", async (path, params) => {
    calls.push([path,params]);
    if (path.startsWith("person/")) return {cast:[show(32,"NG",[18])],crew:[show(33,"ZA",[18])]};
    if (params.with_genres) return {results:[show(34,"NG",[18])]};
    return {results:[show(35,"NG")]};
  });
  assert.equal(calls[2][0], "person/33/tv_credits");
  assert.deepEqual(ids(picks).slice(0,6), [32,31,34,35,33,30]);
});

test("discovery outages preserve good TMDB suggestions and do not prevent rendering", async () => {
  const source = {...wura,similar:{results:[show(40,"NG")]}};
  const picks = await recommendations(source, "tv", async () => { throw Error("429"); });
  assert.equal(picks.length, 10);
  assert.equal(picks[0].id, 40);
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
