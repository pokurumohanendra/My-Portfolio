// Run after `npm run build`: these checks inspect the files deployed by Netlify.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { siteConfig } from "../src/config/site.config.js";
import { projects } from "../src/data/projects.js";
import { posts } from "../src/data/posts.js";
import { schemaForPath } from "../src/lib/profileSchema.js";

const base = siteConfig.siteUrl.replace(/\/$/, "");
const readDist = (...parts) => readFileSync(resolve("dist", ...parts), "utf8");
const decodeHtml = (text) => text.replace(/&(amp|lt|gt|quot|#39|#x27);/gi, (entity) => ({
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#x27;": "'",
})[entity.toLowerCase()]);

function oneTag(html, expression, label) {
  const matches = [...html.matchAll(expression)];
  assert.equal(matches.length, 1, `Expected exactly one ${label}`);
  return decodeHtml(matches[0][1]);
}

function meta(html, attribute, name) {
  const tag = oneTag(
    html,
    new RegExp(`<meta\\b(?=[^>]*\\b${attribute}="${name}")[^>]*\\bcontent="([^"]*)"[^>]*>`, "gi"),
    `${name} meta tag`,
  );
  return tag;
}

function canonical(html) {
  return oneTag(html, /<link\b(?=[^>]*\brel="canonical")[^>]*\bhref="([^"]*)"[^>]*>/gi, "canonical link");
}

function schema(html) {
  const scripts = [...html.matchAll(/<script\b(?=[^>]*\btype="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 1, "Expected exactly one structured data script");
  return JSON.parse(scripts[0][1]);
}

const pages = [
  ...projects.map((project) => ({ path: `/projects/${project.id}/`, title: project.title, description: project.shortDesc })),
  ...posts.map((post) => ({ path: `/writing/${post.slug}/`, title: post.title, description: post.summary })),
];

test("sitemap and robots reference exactly the configured public routes", () => {
  const sitemap = readDist("sitemap.xml");
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => decodeHtml(match[1]));
  const expected = [`${base}/`, ...pages.map((page) => `${base}${page.path}`)];
  assert.equal(new Set(locations).size, locations.length, "Sitemap URLs must be unique");
  assert.deepEqual([...locations].sort(), [...expected].sort());
  assert.match(readDist("robots.txt"), new RegExp(`Sitemap: ${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/sitemap\\.xml`));
});

test("homepage has consistent canonical metadata and profile schema", () => {
  const html = readDist("index.html");
  assert.equal(canonical(html), `${base}/`);
  assert.equal(meta(html, "name", "description"), siteConfig.seo.description);
  assert.equal(meta(html, "property", "og:url"), `${base}/`);
  assert.equal(meta(html, "property", "og:image"), `${base}/og-image-v2.jpg`);
  assert.equal(meta(html, "name", "twitter:image"), `${base}/og-image-v2.jpg`);
  assert.equal(meta(html, "name", "robots"), "index, follow");
  const profile = schema(html);
  assert.equal(profile["@type"], "ProfilePage");
  assert.equal(profile.url, `${base}/`);
  assert.equal(profile.mainEntity["@type"], "Person");
  assert.equal(profile.mainEntity.name, siteConfig.displayName);
  assert.equal(profile.mainEntity.image, `${base}/profile/pokuru-mohanendra.webp`);
  assert.ok(profile.mainEntity.sameAs.includes(siteConfig.social.linkedin));
});

test("schema conversion preserves person details during navigation", () => {
  const profile = schema(readDist("index.html"));
  const person = schemaForPath(profile, "/projects/realview360", base);
  assert.equal(person["@type"], "Person");
  assert.deepEqual(schemaForPath(person, "/", base), profile);
  assert.deepEqual(schemaForPath(person, "/writing/example", base), person);
  assert.throws(() => schemaForPath({ "@type": "Article" }, "/", base), /Expected a Person/);
});

for (const page of pages) {
  test(`generated metadata and schema match ${page.path}`, () => {
    const html = readDist(...page.path.slice(1).split("/"), "index.html");
    const url = `${base}${page.path}`;
    const title = `${page.title} | ${siteConfig.displayName}`;
    assert.equal(oneTag(html, /<title>([^<]*)<\/title>/gi, "title"), title);
    assert.equal(canonical(html), url);
    assert.equal(meta(html, "name", "description"), page.description);
    assert.equal(meta(html, "name", "robots"), "index, follow");
    assert.equal(meta(html, "property", "og:url"), url);
    assert.equal(meta(html, "property", "og:title"), title);
    assert.equal(meta(html, "property", "og:description"), page.description);
    assert.equal(meta(html, "name", "twitter:title"), title);
    assert.equal(meta(html, "name", "twitter:description"), page.description);
    const person = schema(html);
    assert.notEqual(person["@type"], "ProfilePage", "Detail pages must not identify as the homepage ProfilePage");
    assert.equal(person["@type"], "Person");
    assert.equal(person.name, siteConfig.displayName);
    assert.equal(person.image, `${base}/profile/pokuru-mohanendra.webp`);
    assert.ok(person.sameAs.includes(siteConfig.social.linkedin));
    assert.deepEqual(person, schemaForPath(schema(readDist("index.html")), page.path, base));
  });
}
