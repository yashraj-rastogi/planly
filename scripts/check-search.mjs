import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(".next/server/app/" + path, "utf8");
const base = "https://planlyyy.vercel.app";
const paths = ["/", "/tutorial", "/privacy", "/terms", "/faq", "/study-accountability"];
const sitemap = read("sitemap.xml.body");
const robots = read("robots.txt.body");
assert(robots.includes("Sitemap: " + base + "/sitemap.xml"));
assert(robots.includes("Disallow: /api/"));
assert.equal((sitemap.match(/<loc>/g) || []).length, paths.length);
for (const path of paths) {
  const html = read((path.slice(1) || "index") + ".html");
  assert(sitemap.includes("<loc>" + base + path + "</loc>"));
  assert(html.includes('rel="canonical" href="' + base + path + '"'), path);
  assert(html.includes('name="robots" content="index, follow"'), path);
  assert(html.includes('property="og:url" content="' + base + path + '"'));
  assert(html.includes('name="twitter:card"'));
}
for (const slug of ["login","pair","today","partner","settings","week","backlog"]) {
  const html = read(slug + ".html");
  assert(html.includes('name="robots" content="noindex, nofollow"'), slug);
  assert(!html.includes('rel="canonical"'));
}
const graph = JSON.parse(read("index.html").match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
assert.equal(graph["@graph"][1]["@type"], "WebApplication");
console.log("Checked sitemap, robots, 6 public pages, 7 private pages and homepage JSON-LD.");
