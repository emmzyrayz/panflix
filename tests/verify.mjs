import { chromium } from "playwright";
import { gzipSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const baseURL = "http://127.0.0.1:" + (process.env.PANFLIX_PORT || "3417");
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome", headless: true });
const errors = [];
const sizes = {};
const widths = [320,375,390,414,640,768,844,1024,1280,1440,1600,1920];
const routes = ["/","/search","/title/the-hollow","/title/orbit","/saved","/watch/orbit","/watch/the-hollow?s=2&e=1","/settings"];

async function session(width = 1440) {
  const ctx = await browser.newContext({ baseURL, viewport: {width,height:900}, hasTouch:width < 1024 });
  ctx.setDefaultTimeout(12000);
  ctx.on("request", req => {
    if (new URL(req.url()).origin !== baseURL) errors.push("External request " + req.url());
  });
  ctx.on("weberror", err => errors.push(err.error().message));
  const page = await ctx.newPage();
  page.on("console", msg => {if (msg.type() === "error") errors.push(msg.text());});
  return page;
}

async function inspect(page, width, path) {
  const issues = await page.evaluate(() => {
    const problems = [];
    if(document.documentElement.scrollWidth > innerWidth) problems.push("page overflow");
    for(const element of document.querySelectorAll("a, button, input, select")) {
      const box = element.getBoundingClientRect();
      if(!box.width || !box.height) continue;
      const name = element.getAttribute("aria-label") || element.innerText || element.tagName;
      if(box.width < 43.9 || box.height < 43.9) problems.push(name + " " + box.width + "x" + box.height);
      if(!element.closest(".track") && (box.right > innerWidth+1 || box.left < -1)) problems.push(name + " offscreen");
    }
    for (const img of document.images) {
      if(img.complete && !img.naturalWidth) problems.push("broken art " + img.src);
    }
    return [...new Set(problems)];
  });
  if(issues.length) errors.push([width,path,issues]);
}

async function measure(path) {
  const page = await session();
  const chunks = new Map();
  page.on("response", response => {
    if (response.request().resourceType() === "script") {
      chunks.set(response.url(), response.body().then(data => gzipSync(data).length));
    }
  });
  await page.goto(path, {waitUntil:"networkidle"});
  const bytes = (await Promise.all(chunks.values())).reduce((sum,n) => sum+n,0);
  const inline = await page.locator("script:not([src])").allTextContents();
  const inlineGzip = gzipSync(inline.join("\n")).length;
  sizes[path] = {chunks:chunks.size, gzipKiB:+(bytes/1024).toFixed(2), inlineKiB:+(inlineGzip/1024).toFixed(2)};
  console.log(path, sizes[path]);
  await page.context().close();
}

async function matrix() {
  for (const width of widths) {
    const page = await session(width);
    await page.setViewportSize({width,height:width===844 ? 390 : width===320 ? 568 : 900});
    for (const path of routes) {
      await page.goto(path);
      await page.locator("main h1").first().waitFor();
      await inspect(page,width,path);
      if (path === "/" || (width === 320 && path === "/search")) {
        await page.screenshot({path:".review/" + width + (path === "/" ? "" : "-search") + ".png",animations:"disabled"});
      }
    }
    await page.context().close();
    console.log("Checked",width);
  }
}

async function carousel() {
  const page = await session(390);
  await page.clock.install();
  await page.goto("/", {waitUntil:"networkidle"});
  const feature = page.locator(".feature");
  const height = (await feature.boundingBox()).height;
  const selected = async name => {
    await feature.getByRole("heading", {name, exact:true}).waitFor();
    assert.equal(await feature.getByRole("heading").count(), 1);
    assert.equal(await feature.getByRole("link",{name:"Details"}).getAttribute("href"), "/title/" + name.toLowerCase().replaceAll(" ", "-"));
    assert.equal(await feature.locator(".dots [aria-pressed=true]").getAttribute("aria-label"), "Feature " + name);
    assert.equal((await feature.boundingBox()).height, height);
  };
  const advance = async name => {
    await page.clock.fastForward(7100);
    await selected(name);
  };
  await selected("Orbit");
  for (const name of ["Redline","The Hollow","Night Shift","Orbit"]) await advance(name);
  await feature.getByRole("button",{name:"Pause slideshow"}).tap();
  await advance("Orbit");
  await feature.getByRole("button",{name:"Feature Redline"}).tap();
  await advance("Redline");
  await feature.getByRole("button",{name:"Resume slideshow"}).tap();
  await advance("The Hollow");
  await feature.getByRole("link",{name:"Details"}).focus();
  await advance("The Hollow");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.reload({waitUntil:"networkidle"});
  await advance("Orbit");
  assert.equal(await feature.locator(".rotation").isVisible(), false);
  await feature.getByRole("button",{name:"Feature Redline"}).tap();
  await selected("Redline");
  await page.goto("/title/orbit");
  assert.equal(await feature.locator(".dots").count(), 0);
  await page.context().close();
  console.log("Carousel loop, controls, focus, stable height and reduced motion passed");
}

async function flows() {
  const page = await session(390);
  const button = name => page.getByRole("button", {name,exact:true});
  const link = name => page.getByRole("link", {name,exact:true});
  const color = () => page.locator(".app").evaluate(el => getComputedStyle(el).backgroundColor);
  await page.goto("/", {waitUntil:"networkidle"});
  assert.equal(await color(), "rgb(20, 21, 31)");
  await button("Feature Redline").tap();
  await page.getByRole("heading",{name:"Redline",level:1}).waitFor();
  await button("Feature Orbit").tap();
  await button("Next Trending now").tap();
  await button("Previous Trending now").click();
  await link("Search").tap();
  const input = page.getByLabel("Filter by title or genre");
  await input.fill("hollow");
  await page.getByLabel("Genre",{exact:true}).selectOption("Thriller");
  await page.getByLabel("Type",{exact:true}).selectOption("Series");
  await page.getByText("1 title",{exact:true}).waitFor();
  await page.locator(".card a").tap();
  await page.getByLabel("Season").selectOption("2");
  await page.locator(".episode").first().tap();
  await page.getByText("S2 E1 · The lookout").waitFor();
  await button("Play").tap();
  await page.getByText("0:01 / 0:30").waitFor();
  await button("Pause").tap();
  await page.getByLabel("Seek").press("ArrowRight");
  await page.goBack();
  await button("Save The Hollow to watchlist").tap();
  await link("Watchlist").tap();
  await page.waitForURL("**/saved");
  await page.reload();
  await button("Remove The Hollow from watchlist").tap();
  await page.getByText("Your watchlist is empty").waitFor();
  await button("Undo").tap();
  await button("Remove The Hollow from watchlist").waitFor();
  await link("Discover").tap();
  await page.getByText(/Resume at/).click();
  await page.getByText("S2 E1 · The lookout").waitFor();
  await page.getByLabel("Seek").press("End");
  await page.getByText("Demo preview · Ended").waitFor();
  await button("Restart").tap();
  await page.getByText("0:00 / 0:30").waitFor();
  await link("Profile").tap();
  await button("Light").tap();
  await page.reload({waitUntil:"networkidle"});
  assert.equal(await color(),"rgb(245, 247, 252)");
  await page.getByLabel("Reduce motion and transparency").check();
  await link("Discover").tap();
  await page.locator(".feature").waitFor();
  assert.equal(await page.locator(".hero-image").evaluate(el=>getComputedStyle(el,"::after").backgroundImage),"none");
  await page.screenshot({path:".review/light.png"});
  await inspect(page,390,"light");
  await page.context().close();

  const desktop = await session();
  await desktop.emulateMedia({reducedMotion:"reduce"});
  await desktop.goto("/",{waitUntil:"networkidle"});
  assert.equal(await desktop.locator(".feature .button").first().evaluate(el=>getComputedStyle(el).transitionDuration),"0s");
  const cdp = await desktop.context().newCDPSession(desktop);
  await cdp.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-transparency",value:"reduce"}]});
  assert(await desktop.evaluate(()=>matchMedia("(prefers-reduced-transparency: reduce)").matches));
  assert.equal(await desktop.locator(".hero-image").evaluate(el=>getComputedStyle(el,"::after").backgroundImage),"none");
  await desktop.screenshot({path:".review/opaque.png"});
  await desktop.keyboard.press("/");
  await desktop.keyboard.type("No such title");
  await desktop.keyboard.press("Enter");
  await desktop.getByText("No titles found").waitFor();
  await desktop.getByText("Clear all").click();
  await desktop.getByText("16 titles").waitFor();
  await desktop.getByLabel("Filter by title or genre").fill("orbit");
  await desktop.locator(".card a").first().press("Enter");
  await desktop.waitForURL("**/title/orbit");
  await desktop.goBack();
  await desktop.getByText("1 title",{exact:true}).waitFor();
  assert(desktop.url().includes("q=orbit"));
  await desktop.context().close();

  const blocked = await session(375);
  await blocked.addInitScript(()=>Object.defineProperty(window,"localStorage",{get(){throw new Error("denied");}}));
  await blocked.goto("/");
  await blocked.getByText(/Storage unavailable/).waitFor();
  await blocked.getByLabel("Save Orbit to watchlist").first().click();
  await blocked.getByRole("link",{name:"Watchlist",exact:true}).click();
  await blocked.getByText("Orbit",{exact:true}).first().waitFor();
  await blocked.context().close();
  console.log("Guest journeys, keyboard, media preferences and storage fallback passed");
}

try {
  await mkdir(".review", {recursive:true});
  console.log("Chromium",browser.version());
  for (const path of routes) await measure(path);
  await writeFile(".review/sizes.json", JSON.stringify(sizes,null,2));
  await carousel();
  await flows();
  await matrix();
  console.log("Layout and network errors", errors.slice(0,6));
  for (const [path,size] of Object.entries(sizes)) {
    assert(size.gzipKiB > 0 && size.gzipKiB <= 150, path + " outside JS budget");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
