import { chromium } from "playwright";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";

const baseURL = "http://127.0.0.1:" + (process.env.PANFLIX_PORT || "3479");
const browser = await chromium.launch({channel:"chrome"});
const errors = [];
const calls = [];
async function session(width) {
  const page = await browser.newPage({baseURL, viewport:{width,height:850}});
  page.setDefaultTimeout(12000);
  page.on("pageerror", error=>errors.push(error.message));
  page.on("response", response => {
    if (response.url().includes("/api/trailer/") && !response.ok()) errors.push("Trailer HTTP " + response.status());
  });
  await page.route("**/*", route=>{
    const url = new URL(route.request().url());
    if (url.origin === baseURL) {
      if (url.pathname.includes("api/trailer")) calls.push(url.pathname);
      return route.continue();
    }
    if (url.hostname === "image.tmdb.org") return route.fulfill({path:"public/art/orbit.webp",contentType:"image/webp"});
    if (url.hostname === "www.youtube-nocookie.com") return route.fulfill({contentType:"text/html",body:"mock player"});
    errors.push("unexpected origin "+url.origin);
    return route.abort();
  });
  return page;
}

try {
  for (const path of ["/","/search?genre=Action","/title/movie-1","/title/tv-1","/watch/movie-1","/saved"]) {
    const page = await session(320);
    const sizes = new Map();
    page.on("response", r=>{
      if (r.request().resourceType() === "script") sizes.set(r.url(),r.body().then(body=>gzipSync(body).length));
    });
    await page.goto(path,{waitUntil:"networkidle"});
    assert(!/mock-tmdb-only|mock-youtube-only/.test(await page.content()));
    await page.getByText(/This product uses the TMDB API/).waitFor();
    assert.equal(await page.locator("iframe").count(),0);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path);
    const js = (await Promise.all(sizes.values())).reduce((a,b)=>a+b,0)/1024;
    const inline = gzipSync((await page.locator("script:not([src])").allTextContents()).join("")).length/1024;
    console.log(path,"JS",js.toFixed(2),"inline",inline.toFixed(2));
    assert(js > 0 && js <= 150, "JS budget: "+path);
    if (path === "/") assert.equal(await page.locator(".rail").count(),6);
    if (path.startsWith("/search")) assert.equal(await page.locator(".card").count(),20);
    if (path.startsWith("/title") || path.startsWith("/watch")) {
      await page.getByText("More like this").waitFor();
      await page.getByText("Alex Lee").waitFor();
      await page.getByText("F. Li").waitFor();
      await page.getByText(/6,500 votes/).waitFor();
      assert.equal(await page.locator(".card").count(),path==="/title/tv-1" ? 9 : 2);
      assert.equal(await page.locator(".card a[href='/title/tv-1']").count(),0);
      assert.equal(await page.getByText("View on IMDb",{exact:false}).getAttribute("href"),"https://www.imdb.com/title/tt1234567/");
    }
    if (path==="/title/movie-1") await page.getByText("$4,500,000").waitFor();
    if (path==="/title/tv-1") {
      assert.equal(await page.getByText("Budget").count(),0);
      await page.getByText("Season 2",{exact:true}).click();
      await page.getByText("1. Pilot 2").waitFor();
    }
    await page.context().close();
  }
  assert.deepEqual(calls,[]);
  const page = await session(1080);
  await page.goto("/search?q=test&type=Movie",{waitUntil:"networkidle"});
  await page.getByLabel("Save Film 1 to watchlist",{exact:true}).click();
  await page.goto("/saved");
  await page.getByText("Film 1",{exact:true}).click();
  await page.getByText("Watch Trailer").click();
  await page.waitForURL("**/watch/movie-1");
  await page.locator("iframe[src^='https://www.youtube-nocookie.com/embed/12345678901']").waitFor();
  await page.goto("/watch/movie-2",{waitUntil:"networkidle"});
  await page.getByText("Watch Trailer").click();
  await page.locator("iframe[src^='https://www.youtube-nocookie.com/embed/abcdefghijk']").waitFor();
  await page.goto("/title/tv-248509",{waitUntil:"networkidle"});
  for (const route of ["title", "watch"]) {
    await page.waitForURL("**/"+route+"/tv-248509");
    await page.getByText("More like this").waitFor();
    assert.equal(await page.locator(".card").count(),1);
    assert.equal(await page.locator(".card a[href='/title/tv-99']").count(),0);
    await page.locator(".card").first().getByText("Wura",{exact:true}).waitFor();
    if (route === "title") await page.getByText("Watch Trailer").click();
  }
  await page.locator("iframe[src^='https://www.youtube-nocookie.com/embed/kScKga6F1Dc']").waitFor();
  await page.goto("/watch/tv-279364",{waitUntil:"networkidle"});
  assert.equal(await page.locator("iframe").count(),0);
  await page.getByText("Watch Trailer").click();
  await page.locator("iframe[src^='https://www.youtube-nocookie.com/embed/FWHQq2HCQCE']").waitFor();
  await page.goto("/watch/movie-1007216",{waitUntil:"networkidle"});
  await page.getByText("Watch Trailer").click();
  await page.getByText("No trailer available here.").waitFor();
  assert.equal(await page.locator("iframe").count(),0);
  assert.equal(await page.getByText("Search Trailer on YouTube").getAttribute("href"),
    "https://www.youtube.com/results?search_query=Deep%20Cover%202020%20official%20trailer");
  for (const id of [3,3,4]) {
    await page.goto("/watch/movie-"+id,{waitUntil:"networkidle"});
    await page.getByText("Watch Trailer").click();
    await page.getByText("Search Trailer on YouTube").waitFor();
    assert.equal(await page.getByText("Search Trailer on YouTube").getAttribute("href"),
      "https://www.youtube.com/results?search_query=Film%20"+id+"%202025%20official%20trailer");
    assert.equal(await page.locator("iframe").count(),0);
  }
  assert.deepEqual(errors,[]);
  console.log("Mock catalog, credits, recommendations, guest save, trailer and outage flows passed");
} finally {
  await browser.close();
}
