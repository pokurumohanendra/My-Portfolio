import test from "node:test";
import assert from "node:assert/strict";
import githubRepos from "../netlify/functions/github-repos.mjs";

test("uses push order and default-branch commit dates without substituting metadata dates", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const repos = Array.from({ length: 7 }, (_, index) => ({
    name: `project-${index}`,
    pushed_at: `2025-01-${String(index + 1).padStart(2, "0")}T00:00:00Z`,
    updated_at: "2026-12-01T00:00:00Z",
    fork: false,
    archived: false,
  }));
  repos.push({ name: "fork", pushed_at: "2027-01-01T00:00:00Z", fork: true });
  repos.push({ name: "private", pushed_at: "2027-01-01T00:00:00Z", private: true });

  globalThis.fetch = async (url) => {
    calls.push(url);
    if (url.includes("/users/")) return Response.json(repos);
    if (url.includes("project-5")) return new Response("empty repository", { status: 409 });
    return Response.json([{ commit: { committer: { date: "2024-03-01T00:00:00Z" } } }]);
  };

  try {
    const response = await githubRepos();
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(result.map((repo) => repo.name), ["project-6", "project-5", "project-4", "project-3", "project-2", "project-1", "project-0"]);
    assert.equal(result[0].last_commit_at, "2024-03-01T00:00:00Z");
    assert.equal(result[1].last_commit_at, null);
    assert.equal(Object.hasOwn(result[6], "last_commit_at"), false);
    assert.equal(calls.length, 7);
    assert.match(calls[1], /\/commits\?per_page=1$/);
    assert.match(response.headers.get("Netlify-CDN-Cache-Control"), /s-maxage=1800/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("does not cache partial commit results when GitHub rate limits a request", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => url.includes("/users/")
    ? Response.json([{ name: "project", pushed_at: "2025-01-01T00:00:00Z" }])
    : new Response("rate limited", { status: 403 });
  try {
    const response = await githubRepos();
    assert.equal(response.status, 502);
    assert.equal(response.headers.get("Netlify-CDN-Cache-Control"), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("keeps optional GitHub credentials server-side", async () => {
  const originalFetch = globalThis.fetch;
  const previousToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = "test-token";
  const headers = [];
  globalThis.fetch = async (url, options) => {
    headers.push(options.headers.Authorization);
    return url.includes("/users/")
      ? Response.json([{ name: "project", pushed_at: "2025-01-01T00:00:00Z" }])
      : Response.json([{ commit: { committer: { date: "2025-01-01T00:00:00Z" } } }]);
  };
  try {
    const response = await githubRepos();
    assert.equal(response.status, 200);
    assert.deepEqual(headers, ["Bearer test-token", "Bearer test-token"]);
    assert.equal((await response.text()).includes("test-token"), false);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = previousToken;
  }
});

test("returns a clear error when the repository list is unavailable", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("unavailable", { status: 503 });
  try {
    const response = await githubRepos();
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: "GitHub activity is temporarily unavailable." });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
