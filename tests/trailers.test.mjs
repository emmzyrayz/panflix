import test from "node:test";
import assert from "node:assert/strict";
import { day, resolveTrailer, youtubeLookup } from "../src/lib/data/trailers.ts";

const trailer = { site: "YouTube", official: true, type: "Trailer", key: "abcdefghijk" };
const teaser = { ...trailer, type: "Teaser", key: "12345678901" };
const source = videos => ({ tmdbId: 1, name: "Orbit", year: 2026, media: "movie", videos });
const never = async () => assert.fail("unexpected YouTube API request");

function video(id, title, year = 2026, duration = "PT2M15S", channelTitle = "Studio") {
  return {
    id, snippet: { title, publishedAt: year + "-02-12T00:00:00Z", channelTitle, liveBroadcastContent: "none" },
    contentDetails: { duration }, status: { embeddable: true, privacyStatus: "public", uploadStatus: "processed" }
  };
}

function lookupWith(rows) {
  return youtubeLookup("key", async url => Response.json({items: url.pathname.endsWith("/search")
    ? rows.map(row => ({id:{videoId:row.id}})) : rows}));
}

const overrides = [
  ["movie", 1002450, "The Wildflower", 2022, video("tWAa_wKRnW4", "The Wildflower (2022) | Official Trailer", 2022)],
  ["movie", 1007216, "Deep Cover", 2020, video("wILFLE-Pg6g", "Deep Cover (Official Trailer)", 2021, "PT1M34S")],
  ["tv", 223646, "The Plan", 2023, video("B2X2ljh98Ak", "THE PLAN OFFICIAL TRAILER - COMING TO NETFLIX FEB 3", 2023, "PT1M1S")],
  ["movie", 1127135, "Cordelia", 2021, video("VRXOyUHXfbU", "CORDELIA | OFFICIAL TRAILER", 2025, "PT2M")],
  ["tv", 262412, "Abattoir", 2020, video("krVY6ElRnt0", "ABATTOIR (OFFICIAL TRAILER)", 2020, "PT58S")],
  ["tv", 279364, "Tinsel", 2008, video("FWHQq2HCQCE", "Tinsel – Season 1 Promo | Multichoice Studios", 2018, "PT46S")],
  ["movie", 1007088, "The Griot", 2021, video("vtB2T5bPfsQ", "THE GRIOT [An Adeoluwa Owu Film] First Teaser", 2020, "PT1M", "Degzy Films")],
  ["movie", 986444, "Breaded Life", 2021, video("Z8Mv0jVeCV0", "Breadedlife : official Movie Trailer in cinemas nationwide fromApril 16", 2021, "PT2M15S", "BIODUNSTEPHEN TV")],
  ["movie", 1210733, "Malaika", 2023, video("28HWl8ZNUPw", "Trailer Malaika | Nollywood Movie | Toyin Abraham", 2023, "PT1M8S", "Black Media Brands Studios")],
  ["movie", 642803, "Òlòtūré", 2019, video("hR7eGhTnOxw", "Oloture | Official Trailer | Netflix", 2020, "PT1M42S", "EbonyLife Films")],
  ["tv", 303978, "ETiTi", 2025, video("QwXXanTf3Ck", "ETITI (OFFICIAL TRAILER)", 2025, "PT1M17S", "Basketmouth")]
];

for (const [media, tmdbId, name, year, row] of overrides) {
  test(name + " uses only its verified ID, even after a cached miss", async () => {
    const item = {media, tmdbId, name, year, videos:[]};
    const calls = [];
    const lookup = youtubeLookup("key", async url => {
      calls.push([url.pathname, url.searchParams.get("id")]);
      return Response.json({items: url.pathname.endsWith("/search") ? [] : [row]});
    });
    // Simulate the same title query being cached before curation.
    assert.equal(await lookup(name+" "+year+" official trailer"), null);
    calls.length = 0;
    assert.deepEqual(await Promise.all([resolveTrailer(item,lookup),resolveTrailer(item,lookup)]),[row.id,row.id]);
    assert.deepEqual(calls,[["/youtube/v3/videos",row.id]]);
    assert.equal(await resolveTrailer({...item, videos:undefined},lookup),row.id);
    assert.equal(await resolveTrailer(item),null);
    // The same numeric ID in the other TMDB namespace must take the normal path.
    assert.equal(await resolveTrailer({...item,media:media==="tv"?"movie":"tv",videos:[trailer]},never),trailer.key);
  });

  test(name + " excludes a failed override from TMDB and permits a different teaser", async () => {
    const videos = [{...trailer,key:row.id}, {...trailer,key:row.id,official:false}];
    const item = {media, tmdbId, name, year, videos};
    const blocked = lookupWith([{...row,status:{...row.status,embeddable:false}}]);
    assert.equal(await resolveTrailer(item,blocked),null);
    assert.equal(await resolveTrailer({...item,videos:[...videos,teaser]},blocked),teaser.key);
  });
}

const tinsel = {media:"tv",tmdbId:279364,name:"Tinsel",year:2008,videos:[]};
const promo = overrides[5][4];

test("the Tinsel season 1 promo is not eligible for automatic matching", async () => {
  const alternate = video(teaser.key,"Tinsel Season 1 Promo 2008",2008,"PT46S");
  assert.equal(await resolveTrailer({...tinsel,tmdbId:9},lookupWith([promo, alternate])),null);
  assert.equal(await resolveTrailer(tinsel,lookupWith([alternate])),null);
});

test("curated availability is rechecked after both a success and a miss", async () => {
  const calls = [];
  let available = false;
  const lookup = youtubeLookup("key",async url => {
    calls.push(url.pathname);
    return Response.json({items:available ? [promo] : []});
  });
  const item = {...tinsel,videos:[{...trailer,key:promo.id},teaser]};
  assert.equal(await lookup([promo.id]),null);
  available = true;
  assert.equal(await resolveTrailer(item,lookup),promo.id);
  available = false;
  assert.equal(await resolveTrailer(item,lookup),teaser.key);
  available = true;
  assert.equal(await resolveTrailer(item,lookup),promo.id);
  assert.deepEqual(calls,Array(4).fill("/youtube/v3/videos"));
});

test("missing, private, blocked, live or full-length overrides cannot re-enter via TMDB", async () => {
  const item = {...tinsel,videos:[{...trailer,key:promo.id},{...trailer,key:promo.id,official:false}]};
  for (const rows of [
    [], [{...promo,status:{...promo.status,privacyStatus:"private"}}],
    [{...promo,status:{...promo.status,embeddable:false}}],
    [{...promo,status:{...promo.status,uploadStatus:"deleted"}}],
    [{...promo,snippet:{...promo.snippet,liveBroadcastContent:"live"}}],
    [{...promo,contentDetails:{duration:"PT1H45M"}}], [{...promo,status:undefined}]
  ]) {
    assert.equal(await resolveTrailer(item,lookupWith(rows)),null);
    assert.equal(await resolveTrailer({...item,videos:[...item.videos,teaser]},lookupWith(rows)),teaser.key);
  }
  assert.equal(await resolveTrailer(item),null);
});

test("a failed override cannot reappear from a cached search, but an eligible alternate can", async () => {
  const [media,tmdbId,name,year,row] = overrides[0];
  const item = {media,tmdbId,name,year,videos:[]};
  for (const alternate of [false,true]) {
    const rows = [row];
    if (alternate) rows.push(video(teaser.key,"The Wildflower 2022 Trailer",2022));
    const calls = [];
    let unavailable = false;
    const lookup = youtubeLookup("key",async url => {
      calls.push(url.pathname);
      if (url.pathname.endsWith("/search")) return Response.json({items:rows.map(v=>({id:{videoId:v.id}}))});
      return Response.json({items:unavailable ? [] : rows});
    });
    await lookup(name+" "+year+" official trailer");
    unavailable = true;
    assert.equal(await resolveTrailer(item,lookup),alternate ? teaser.key : null);
    assert.deepEqual(calls,["/youtube/v3/search","/youtube/v3/videos","/youtube/v3/videos"]);
  }
});

test("curated checks respect YouTube cooldown and fail closed on errors", async () => {
  const calls = [];
  const lookup = youtubeLookup("key",async url => {
    calls.push(url.pathname);
    return new Response(null,{status:429});
  });
  assert.equal(await resolveTrailer(tinsel,lookup),null);
  assert.equal(await resolveTrailer({...tinsel,videos:[trailer]},lookup),trailer.key);
  assert.deepEqual(calls,["/youtube/v3/videos"]);
});

test("external-only titles including Dérè never request YouTube or embed unverified IDs", async () => {
  for (const [media,tmdbId] of [["movie",527593],["tv",298163],["tv",305098],["tv",207907]]) {
    for (const videos of [[],[trailer]]) {
      assert.equal(await resolveTrailer({...source(videos),media,tmdbId},never),null);
    }
  }
  assert.equal(await resolveTrailer({...source([trailer]),media:"movie",tmdbId:207907},never),trailer.key);
});

test("official trailer outranks teaser and unofficial trailer", async () => {
  const list = [{ ...trailer, official: false, key: "ZZZZZZZZZZZ" }, teaser, trailer];
  assert.equal(await resolveTrailer(source(list), never), trailer.key);
  assert.equal(await resolveTrailer(source(list.slice(0, 2)), never), teaser.key);
});

test("no API request for broken TMDB responses, arbitrary YouTube clips, bad IDs, or absent keys", async () => {
  for (const value of [null, undefined, {}, [null], [{}], [{ ...trailer, key: "../bad" }],
    [{ ...trailer, type: "Clip" }], [{ ...trailer, official: false, key: "bad" }],
    [{ ...trailer, official: undefined }], [{ ...trailer, official: false, type: "Featurette" }]]) {
    assert.equal(await resolveTrailer(source(value), never), null);
  }
  assert.equal(await resolveTrailer(source([])), null);
  assert.equal(await resolveTrailer(source([{ ...trailer, official: false }])), null);
  assert.equal(await resolveTrailer(source([]), youtubeLookup("", never)), null);
});

const unverified = (key, type = "Trailer") => ({ ...trailer, key, type, official: false });

test("unofficial Nollywood trailers pass the same metadata checks without a search", async () => {
  const rows = [
    video("hzO2BjNna90", "Chief Daddy | Official Trailer | EbonyLife Films", 2018, "PT2M28S", "EbonyLife Films"),
    video("5iB9aKb_IDI", "Chief Daddy | Teaser | EbonyLife Films", 2018, "PT1M", "EbonyLife Films"),
    video("jh10b97tqJM", "Afamefuna (An Nwa Boi Story) | 2023 Nollywood Movie | Trailer | Stan Nze", 2023, "PT2M2S"),
    video("kScKga6F1Dc", "BABY FARM OFFICIAL TRAILER", 2025, "PT2M8S"),
    video("oPAxVbqh8cI", "The Smart Money Woman (Trailer)", 2020, "PT1M42S")
  ];
  const calls = [];
  const lookup = youtubeLookup("key", async url => {
    calls.push([url.pathname, url.searchParams.get("id")]);
    return Response.json({items: rows});
  });
  for (const [name, year, media, id] of [
    ["Chief Daddy", 2018, "movie", rows[0].id],
    ["Áfàméfùnà: An Nwa Boi Story", 2023, "movie", rows[2].id],
    ["Baby Farm", 2025, "tv", rows[3].id],
    ["The Smart Money Woman", 2020, "tv", rows[4].id]
  ]) {
    const videos = [unverified(id), unverified(id)];
    if (name === "Chief Daddy") videos.unshift(unverified(rows[1].id, "Teaser"));
    const resolve = () => resolveTrailer({name, year, media, videos}, lookup);
    assert.deepEqual(await Promise.all([resolve(), resolve()]), [id, id]);
    assert.equal(await resolve(), id);
  }
  assert.deepEqual(calls, ["hzO2BjNna90,5iB9aKb_IDI", "jh10b97tqJM", "kScKga6F1Dc", "oPAxVbqh8cI"]
    .map(ids => ["/youtube/v3/videos", ids]));
});

test("unofficial TMDB IDs reject mismatches, full films and unavailable uploads without searching", async () => {
  const id = trailer.key;
  const good = video(id, "Orbit 2026 Official Trailer");
  for (const row of [
    video(id, "Another Orbit 2026 Official Trailer"), video(id, "Orbit Official Trailer 2018"),
    video(id, "Orbit 2026 Series Trailer"), video(id, "Orbit 2026 Trailer Reaction"),
    video(id, good.snippet.title, 2026, "PT2H32M55S"), video(id, "Orbit 2026 Full Movie Trailer"),
    {...good, status: {...good.status, embeddable: false}}, {...good, status: {...good.status, privacyStatus: "private"}},
    {...good, id: teaser.key}, {...good, contentDetails: undefined}
  ]) {
    let now = 0;
    const calls = [];
    const lookup = youtubeLookup("key", async url => {
      calls.push(url.pathname);
      return Response.json({items:[row]});
    }, () => now);
    for (now of [0, day*1000-1, day*1000]) {
      assert.equal(await resolveTrailer(source([unverified(id)]), lookup), null);
      assert.equal(calls.length, now === day*1000 ? 2 : 1);
    }
    assert.deepEqual(calls, ["/youtube/v3/videos", "/youtube/v3/videos"]);
  }
});

test("direct checks batch five IDs, prefer trailer slots and share cooldown with searches", async () => {
  const calls = [];
  const lookup = youtubeLookup("key", async url => {
    calls.push([url.pathname, url.searchParams.get("id")]);
    return new Response(null, {status:429});
  });
  const ids = Array.from({length:6}, (_, i) => "abcdefghij" + i);
  const videos = [unverified(teaser.key, "Teaser"), ...ids.map(id => unverified(id))];
  assert.equal(await resolveTrailer(source(videos), lookup), null);
  assert.equal(await resolveTrailer(source([]), lookup), null);
  assert.deepEqual(calls, [["/youtube/v3/videos", ids.slice(0,5).join(",")]]);
});

test("a checked teaser can replace an unsafe unofficial trailer", async () => {
  const lookup = lookupWith([video(trailer.key, "Orbit 2026 Trailer", 2026, "PT2H"),
    video(teaser.key, "Orbit 2026 Teaser")]);
  const item = source([unverified(trailer.key), unverified(teaser.key, "Teaser")]);
  assert.equal(await resolveTrailer(item, lookup), teaser.key);
  assert.equal(await resolveTrailer({...item, name: "Different Title"}, lookup), null);
});

test("one search and one metadata batch serve parallel and cached requests", async () => {
  const calls = [];
  const search = youtubeLookup("test-key", async (url, options) => {
    calls.push({url, options});
    if (url.pathname.endsWith("/videos")) return Response.json({items:[
      video(trailer.key, "Orbit (2026) Official Trailer"), video(teaser.key, "Not Orbit Official Trailer")
    ]});
    return Response.json({items:["invalid",teaser.key,trailer.key,trailer.key].map(videoId=>({id:{videoId}}))});
  });
  const item = source([{ ...trailer, site: "Vimeo" }]);
  const ids = await Promise.all([resolveTrailer(item, search), resolveTrailer(item, search)]);
  assert.deepEqual(ids, [trailer.key, trailer.key]);
  assert.equal(await resolveTrailer(item, search), trailer.key);
  assert.equal(calls.length, 2);
  const [find, details] = calls.map(call=>call.url);
  assert.equal(find.pathname, "/youtube/v3/search");
  assert.equal(find.searchParams.get("q"), "Orbit 2026 official trailer");
  assert.equal(find.searchParams.get("type"), "video");
  assert.equal(find.searchParams.get("videoEmbeddable"), "true");
  assert.equal(find.searchParams.get("videoSyndicated"), "true");
  assert.equal(find.searchParams.get("videoDuration"), "short");
  assert.equal(details.pathname,"/youtube/v3/videos");
  assert.equal(details.searchParams.get("id"),teaser.key+","+trailer.key);
  assert.equal(details.searchParams.get("part"),"snippet,contentDetails,status");
  for (const {url, options} of calls) {
    assert.equal(url.origin,"https://www.googleapis.com");
    assert.equal(url.searchParams.has("key"), false);
    assert.equal(options.headers["x-goog-api-key"], "test-key");
  }
});

test("Different Worlds must not resolve to Netflix's A Different World", async () => {
  const item = {...source([]), name:"Different Worlds",year:2020};
  const wrong = video("W8jMEXwErvk","A Different World | Official Trailer | Netflix",2026);
  assert.equal(await resolveTrailer(item, lookupWith([wrong])), null);
  assert.equal(await resolveTrailer({...item,year:2026}, lookupWith([wrong])), null);
});

test("The Party (2025 series) rejects the 2017 film even with the same title", async () => {
  const item = {...source([]), name:"The Party",year:2025,media:"tv"};
  const wrong = video("Wb4FF6lCqFw","The Party - Official Trailer",2017,"PT2M5S","Madman Films");
  assert.equal(await resolveTrailer(item, lookupWith([wrong])), null);
  const reupload = video(teaser.key,"The Party (2017) Official Trailer",2025);
  const correct = video(trailer.key,"The Party | Official Series Trailer | 2025",2025);
  assert.equal(await resolveTrailer(item, lookupWith([wrong,reupload,correct])),trailer.key);
});

test("A Child Called Stay rejects the feature even if mislabeled as an official trailer", async () => {
  const item = {...source([]),name:"A Child Called Stay"};
  for (const title of ["A CHILD CALLED STAY. STARRING BIMBO ADEMOYE", "A Child Called Stay Official Trailer"]) {
    const film = video("2srDeu-HQxo",title,2026,"PT2H32M55S");
    assert.equal(await resolveTrailer(item, lookupWith([film])), null);
  }
});

test("matching movie and series trailers survive strict filtering", async () => {
  const movie = video("ArqNbp7-Djg","Elevator Baby Nollywood trailer 2019 I Nollybox",2019,"PT1M23S");
  const tv = video("UhU57OgGp50","Bandish Bandits - Official Trailer | Anand Tiwari | Amazon Original | Aug 4",2020,"PT2M59S");
  const search = lookupWith([movie,tv]);
  assert.equal(await resolveTrailer({...source([]),name:"Elevator Baby",year:2019},search),movie.id);
  assert.equal(await resolveTrailer({...source([]),name:"Bandish Bandits",year:2020,media:"tv"},search),tv.id);
});

test("a better studio match can outrank the first result, with punctuation and accents normalized", async () => {
  const item = {...source([]),name:"The Café: After Dark",studios:["Bright Media"]};
  const repost = video(teaser.key,"The Cafe After Dark Trailer",2026);
  const official = video(trailer.key,"THE CAFÉ – AFTER DARK | Official Trailer",2025,"PT95S","Bright Media UK");
  assert.equal(await resolveTrailer(item,lookupWith([repost,official])),trailer.key);
  assert.equal(await resolveTrailer(item,lookupWith([video(teaser.key,"The Cafe After Dark | Teaser")])),teaser.key);
});

test("rejects sequels, unrelated formats, fan edits, missing proof and non-trailer uploads", async () => {
  for (const title of ["Orbit 2 Official Trailer 2026","Orbit Returns Official Trailer 2026",
    "Orbit 2026 Official Trailer Reaction","Orbit 2026 Fan-Made Trailer","Orbit 2026 Full Movie Trailer",
    "Orbit 2026 Official Trailer Breakdown","Orbit 2026 Series Trailer","Orbit 2026 Interview",
    "Orbit 2026 Concept Trailer","Orbit Official Trailer","Orbit 2026 Trailer | Gameplay"]) {
    assert.equal(await resolveTrailer(source([]),lookupWith([video(trailer.key,title)])),null,title);
  }
});

test("missing or invalid metadata never allows an unchecked video", async () => {
  const row = video(trailer.key,"Orbit Official Trailer 2026");
  for (const duration of ["PT9S","PT4M","PT1H","PT2H32M55S","PT","invalid",null]) {
    const bad = {...row,contentDetails:{duration}};
    assert.equal(await resolveTrailer(source([]), lookupWith([bad])),null);
  }
  for (const bad of [
    {...row,status:{...row.status,embeddable:false}}, {...row,status:{...row.status,privacyStatus:"private"}},
    {...row,snippet:{...row.snippet,liveBroadcastContent:"upcoming"}},
    {...row,snippet:{...row.snippet,publishedAt:"bad"}}, {...row,contentDetails:undefined}
  ]) assert.equal(await resolveTrailer(source([]),lookupWith([bad])),null);
});

test("rejected matches remain cached for 24h and share a single batch", async () => {
  let now=0;
  const calls=[];
  const lookup = youtubeLookup("key",async url=>{
    calls.push(url.pathname);
    return Response.json({items:url.pathname.endsWith("/search") ? [{id:{videoId:trailer.key}}] :
      [video(trailer.key,"Another Film | Official Trailer")]});
  },()=>now);
  for (now of [0, day*1000-1, day*1000]) {
    assert.equal(await resolveTrailer(source([]),lookup),null);
    assert.equal(calls.length,now===day*1000 ? 4 : 2);
  }
});

test("a metadata quota error stops new searches and never returns the raw search ID", async () => {
  for (const status of [403,429]) {
    const calls=[];
    const lookup = youtubeLookup("key",async url=>{
      calls.push(url.pathname);
      return url.pathname.endsWith("/search") ? Response.json({items:[{id:{videoId:trailer.key}}]}) :
        new Response(null,{status,headers:{"Retry-After":"7200"}});
    });
    assert.equal(await resolveTrailer(source([]),lookup),null);
    assert.equal(await resolveTrailer({...source([]),name:"Another Title"},lookup),null);
    assert.deepEqual(calls,["/youtube/v3/search","/youtube/v3/videos"]);
  }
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
