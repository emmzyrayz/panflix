// Test-only server preload. Never send fixtures or credentials to a third party.
if (process.env.TMDB_API_READ_TOKEN !== "mock-tmdb-only" || process.env.YOUTUBE_API_KEY !== "mock-youtube-only") {
  throw Error("Run with mock credentials only");
}

const original = globalThis.fetch;
// Isolate each run from prior builds' cached fixture responses. Next includes
// the authorization header in its server fetch cache key.
process.env.TMDB_API_READ_TOKEN = "mock-tmdb-only-" + process.pid;
const genres = [{id: 28, name: "Action"}, {id: 18, name: "Drama"}];
function row(id, tv = false) {
  return {
    id, media_type: tv ? "tv" : "movie", [tv ? "name" : "title"]: (tv ? "Show " : "Film ") + id,
    poster_path: "/poster.jpg", backdrop_path: "/scene.jpg", vote_average: 7.8,
    overview: "A pilot discovers a new world.", genre_ids: [28], genres: genres.slice(0,1),
    [tv ? "first_air_date" : "release_date"]: "2025-03-20"
  };
}
globalThis.fetch = async (input, options) => {
  const url = new URL(input.url ?? input);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return original(input, options);
  const headers = new Headers(options?.headers ?? input.headers);
  if (url.hostname === "www.googleapis.com") {
    if (headers.get("x-goog-api-key") !== "mock-youtube-only") throw Error("Missing YouTube auth");
    if (url.pathname.endsWith("/videos")) {
      const ids = url.searchParams.get("id").split(",");
      if (ids[0] === "FWHQq2HCQCE" || ids[0] === "wILFLE-Pg6g") {
        const promo = ids[0] === "FWHQq2HCQCE";
        return Response.json({items:[{
          id:ids[0], snippet:{title:promo ? "Tinsel – Season 1 Promo" : "Deep Cover (Official Trailer)",
            publishedAt:promo ? "2018-07-02T00:00:00Z" : "2021-02-12T00:00:00Z",liveBroadcastContent:"none"},
          status:{embeddable:promo,privacyStatus:"public",uploadStatus:"processed"},
          contentDetails:{duration:promo ? "PT46S" : "PT1M34S"}
        }]});
      }
      return Response.json({items:ids.map(id=>({
        id, snippet:{title:id==="kScKga6F1Dc" ? "BABY FARM OFFICIAL TRAILER" :
          id==="abcdefghijk" ? "Film 2 (2025) Official Trailer" : "Film 3 (2025) Official Trailer",
          publishedAt:"2025-01-07T00:00:00Z",channelTitle:"Studio",liveBroadcastContent:"none"},
        status:{embeddable:true,privacyStatus:"public",uploadStatus:"processed"},
        contentDetails:{duration:id==="fullfilm123" ? "PT2H32M55S" : "PT1M42S"}
      }))});
    }
    const query = url.searchParams.get("q");
    console.log("Mock search", query);
    const ids = query.includes("Film 2") ? ["fullfilm123","abcdefghijk"] : ["fullfilm123"];
    return Response.json({items:ids.map(videoId=>({id:{videoId}}))});
  }
  if (url.hostname !== "api.themoviedb.org" || headers.get("authorization") !== "Bearer " + process.env.TMDB_API_READ_TOKEN) {
    throw Error("Unexpected outbound request in mock test");
  }
  const path = url.pathname.slice(3);
  if (path.startsWith("genre/")) return Response.json({genres});
  if (path.endsWith("/videos")) {
    // A stale TMDB record must not put the unembeddable override back in the player.
    if (path === "movie/1007216/videos") return Response.json({results:[
      {site:"YouTube",type:"Trailer",official:true,key:"wILFLE-Pg6g"}
    ]});
    if (path === "tv/248509/videos") return Response.json({results:[
      {site:"YouTube",type:"Trailer",official:false,key:"kScKga6F1Dc"}
    ]});
    if (path === "movie/4/videos") return new Response(null,{status:429,headers:{"Retry-After":"60"}});
    return Response.json({results: path === "movie/1/videos" ?
      [{site:"YouTube",type:"Trailer",official:true,key:"12345678901"}] : []});
  }
  if (path.includes("/season/")) return Response.json({episodes:[{episode_number:1,name:"Pilot " + path.at(-1),overview:"First flight"}]});
  if (path === "tv/279364") return Response.json({...row(279364,true),name:"Tinsel",first_air_date:"2008-01-01"});
  if (path === "movie/1007216") return Response.json({...row(1007216),title:"Deep Cover",release_date:"2020-01-01"});
  if (path === "tv/248509") return Response.json({
    ...row(248509, true), name:"Baby Farm", origin_country:["NG"], genres:[],
    recommendations:{results:[{...row(99,true),origin_country:["US"]}]}
  });
  if (path === "discover/tv" && url.searchParams.get("with_origin_country") === "NG") {
    return Response.json({results:[row(248509,true), {...row(245045,true),name:"Wura",origin_country:["NG"]}]});
  }
  const match = /^(movie|tv)\/(\d+)$/.exec(path);
  if (match) {
    const tv = match[1] === "tv";
    return Response.json({
      ...row(Number(match[2]), tv), vote_count: 6500, external_ids: {imdb_id:"tt1234567"},
      credits:{cast:[{name:"Alex Lee",character:"Ava",profile_path:"/actor.jpg"}],crew:[{name:"F. Li",job:"Director"}]},
      recommendations:{results:tv ? [] : [row(20,tv)]}, similar:{results:tv ? [] : [row(20,tv),row(21,tv)]},
      ...(tv ? {seasons:[1,2].map(s=>({season_number:s,name:"Season "+s,episode_count:1}))} :
        {budget:4500000,revenue:12000000,runtime:115})
    });
  }
  if (path.startsWith("search/") && url.searchParams.get("query") !== "test") return Response.json({results:[],total_pages:1});
  if (path.startsWith("discover/") && url.searchParams.get("with_genres") !== "28") return Response.json({results:[],total_pages:1});
  const tv = path.startsWith("tv/") || path.endsWith("/tv");
  return Response.json({results:Array.from({length:10},(_,i)=>row(i+1,tv)),total_pages:1});
};
