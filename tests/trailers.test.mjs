import test from "node:test";
import assert from "node:assert/strict";
import { day, resolveTrailer, youtubeLookup } from "../src/lib/data/trailers.ts";

const trailer = { site: "YouTube", official: true, type: "Trailer", key: "abcdefghijk" };
const teaser = { ...trailer, type: "Teaser", key: "12345678901" };
const source = videos => ({ name: "Orbit", year: 2026, videos });
const never = async () => assert.fail("unexpected YouTube API request");

test("official trailer outranks teaser and unofficial trailer", async () => {
  const list = [{ ...trailer, official: false, key: "ZZZZZZZZZZZ" }, teaser, trailer];
  assert.equal(await resolveTrailer(source(list), never), trailer.key);
  assert.equal(await resolveTrailer(source(list.slice(0, 2)), never), teaser.key);
});

test("no API request for broken TMDB responses, arbitrary YouTube clips, bad IDs, or absent keys", async () => {
  for (const value of [null, undefined, {}, [null], [{}], [{ ...trailer, key: "../bad" }],
    [{ ...trailer, type: "Clip" }], [{ ...trailer, official: false }]]) {
    assert.equal(await resolveTrailer(source(value), never), null);
  }
  assert.equal(await resolveTrailer(source([])), null);
  assert.equal(await resolveTrailer(source([]), youtubeLookup("", never)), null);
});

test("a non-YouTube result permits one precise embeddable video search", async () => {
  let calls = 0;
  const search = youtubeLookup("test-key", async (url, options) => {
    calls++;
    assert.equal(url.origin + url.pathname, "https://www.googleapis.com/youtube/v3/search");
    assert.equal(url.searchParams.get("q"), "Orbit 2026 official trailer");
    assert.equal(url.searchParams.get("type"), "video");
    assert.equal(url.searchParams.get("videoEmbeddable"), "true");
    assert.equal(url.searchParams.get("part"), "snippet");
    assert.equal(url.searchParams.has("key"), false);
    assert.equal(options.headers["x-goog-api-key"], "test-key");
    return Response.json({ items: [{ id: { videoId: "invalid" } }, { id: { videoId: trailer.key } }] });
  });
  const item = source([{ ...trailer, site: "Vimeo" }]);
  const ids = await Promise.all([resolveTrailer(item, search), resolveTrailer(item, search)]);
  assert.deepEqual(ids, [trailer.key, trailer.key]);
  assert.equal(await resolveTrailer(item, search), trailer.key);
  assert.equal(calls, 1);
});

test("misses, malformed IDs, transport and HTTP errors stay negative for 24 hours", async () => {
  assert.equal(day, 86400);
  for (const response of [() => Response.json({items: []}), () => Response.json({items: [{id:{videoId:"bad"}}]}),
    () => new Response(null, {status:500}), () => {throw Error("timeout");}]) {
    let calls = 0, now = 0;
    const lookup = youtubeLookup("key", async () => {calls++;return response();}, () => now);
    assert.equal(await lookup("title"), null);
    now = 86399999;
    assert.equal(await lookup("title"), null);
    assert.equal(calls, 1);
    now++;
    await lookup("title");
    assert.equal(calls, 2);
  }
});

test("YouTube 429 Retry-After and quota 403 cool down other title searches", async () => {
  for (const status of [403,429]) {
    let calls = 0, now = 0;
    const lookup = youtubeLookup("key", async () => {
      calls++;
      return new Response(null, {status, headers: {"Retry-After":"7200"}});
    }, () => now);
    await lookup("one");
    now = 7199999;
    await lookup("two");
    assert.equal(calls, 1);
    now = (status === 403 ? day : 7200) * 1000;
    await lookup("three");
    assert.equal(calls, 2);
  }
});

test("per-worker quota guard reserves headroom for other requests", async () => {
  let calls = 0;
  const lookup = youtubeLookup("key", async () => {calls++;return Response.json({items:[]});});
  for (let n=0; n<110; n++) await lookup(String(n));
  assert.equal(calls, 90);
});
