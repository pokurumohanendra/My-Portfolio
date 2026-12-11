// Write the SPA shell with page-specific metadata for direct project and post URLs.
// The React app still renders the page and updates these tags during navigation.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { siteConfig } from "../src/config/site.config.js";
import { projects } from "../src/data/projects.js";
import { posts } from "../src/data/posts.js";
import { schemaForPath } from "../src/lib/profileSchema.js";

const dist = resolve("dist");
const shell = readFileSync(resolve(dist, "index.html"), "utf8");
const base = siteConfig.siteUrl.replace(/\/$/, "");
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

function replaceRequired(html, pattern, replacement) {
  if (!pattern.test(html)) throw new Error(`Missing expected metadata: ${pattern}`);
  return html.replace(pattern, () => replacement);
}

function renderPage(path, title, description) {
  const fullTitle = escapeHtml(`${title} | ${siteConfig.displayName}`);
  const text = escapeHtml(description);
  const url = escapeHtml(`${base}${path}`);
  let html = replaceRequired(shell, /<title>[^<]*<\/title>/i, `<title>${fullTitle}</title>`);
  const schemaPattern = /(<script\b(?=[^>]*\bid="profile-page-schema")(?=[^>]*\btype="application\/ld\+json")[^>]*>)([\s\S]*?)(<\/script>)/i;
  const schemaMatch = html.match(schemaPattern);
  if (!schemaMatch) throw new Error("Missing profile structured data");
  const schema = schemaForPath(JSON.parse(schemaMatch[2]), path, base);
  const json = JSON.stringify(schema).replace(/</g, "\\u003c");
  html = replaceRequired(html, schemaPattern, `${schemaMatch[1]}${json}${schemaMatch[3]}`);
  const tags = [
    [/<meta\b(?=[^>]*\bname="description")[^>]*>/i, `<meta name="description" content="${text}" />`],
    [/<link\b(?=[^>]*\brel="canonical")[^>]*>/i, `<link rel="canonical" href="${url}" />`],
    ...[
      ["og:title", fullTitle], ["og:description", text], ["og:url", url],
    ].map(([name, content]) => [new RegExp(`<meta\\b(?=[^>]*\\bproperty="${name}")[^>]*>`, "i"), `<meta property="${name}" content="${content}" />`]),
    ...[
      ["twitter:title", fullTitle], ["twitter:description", text],
    ].map(([name, content]) => [new RegExp(`<meta\\b(?=[^>]*\\bname="${name}")[^>]*>`, "i"), `<meta name="${name}" content="${content}" />`]),
  ];
  for (const [pattern, tag] of tags) html = replaceRequired(html, pattern, tag);
  return html;
}

const pages = [
  ...projects.map((project) => ({ section: "projects", slug: project.id, title: project.title, description: project.shortDesc })),
  ...posts.map((post) => ({ section: "writing", slug: post.slug, title: post.title, description: post.summary })),
];

for (const page of pages) {
  if (!/^[a-z0-9-]+$/.test(page.slug)) throw new Error(`Invalid page slug: ${page.slug}`);
  const directory = resolve(dist, page.section, page.slug);
  mkdirSync(directory, { recursive: true });
  writeFileSync(resolve(directory, "index.html"), renderPage(`/${page.section}/${page.slug}/`, page.title, page.description));
}
console.log(`Wrote metadata for ${pages.length} project and writing pages`);
