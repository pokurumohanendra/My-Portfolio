const USERNAME = "pokurumohanendra";
const GITHUB_API_URL = `https://api.github.com/users/${USERNAME}/repos?per_page=100&sort=pushed`;
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };
const SHOWN = 6;
const githubHeaders = () => ({
  Accept: "application/vnd.github+json",
  "User-Agent": "pokuru-mohanendra-portfolio",
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
});

async function addLatestCommit(repo) {
  const url = `https://api.github.com/repos/${encodeURIComponent(USERNAME)}/${encodeURIComponent(repo.name)}/commits?per_page=1`;
  const response = await fetch(url, { headers: githubHeaders() });
  // GitHub returns 409 for an empty repository and 404 if it was removed.
  if (response.status === 404 || response.status === 409) {
    return { ...repo, last_commit_at: null };
  }
  if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
  const commits = await response.json();
  if (!Array.isArray(commits)) throw new Error("Invalid GitHub commits response");
  const date = commits[0]?.commit?.committer?.date;
  return { ...repo, last_commit_at: date && Number.isFinite(Date.parse(date)) ? date : null };
}

export default async () => {
  try {
    const response = await fetch(GITHUB_API_URL, {
      headers: githubHeaders(),
    });

    if (!response.ok) {
      throw new Error(`GitHub returned ${response.status}`);
    }

    const repos = await response.json();
    if (!Array.isArray(repos)) throw new Error("Invalid GitHub response");
    const eligible = repos
      .filter((repo) => !repo.private && !repo.fork && !repo.archived)
      .sort((a, b) => (Date.parse(b.pushed_at) || 0) - (Date.parse(a.pushed_at) || 0));
    const recent = await Promise.all(eligible.slice(0, SHOWN).map(addLatestCommit));

    return new Response(JSON.stringify([...recent, ...eligible.slice(SHOWN)]), {
      headers: {
        ...JSON_HEADERS,
        "Cache-Control": "public, max-age=300",
        "Netlify-CDN-Cache-Control": "public, durable, s-maxage=1800, stale-while-revalidate=86400",
      },
    });
  } catch {
    return new Response(JSON.stringify({ error: "GitHub activity is temporarily unavailable." }), {
      status: 502,
      headers: JSON_HEADERS,
    });
  }
};
