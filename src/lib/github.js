import { siteConfig } from "../config/site.config";

/** "https://github.com/someone" -> "someone" */
export const githubUsername = () => {
  try {
    return new URL(siteConfig.social.github).pathname.split("/").filter(Boolean)[0] || "";
  } catch {
    return "";
  }
};

/**
 * Public, non-fork, non-archived repositories, ordered by recent pushes.
 * Uses the cached Netlify endpoint first and GitHub's public API as a fallback.
 */
export async function fetchRepos(username, signal) {
  const sources = [
    "/.netlify/functions/github-repos",
    `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed`,
  ];
  let repos;

  for (const url of sources) {
    try {
      const res = await fetch(url, { signal, headers: { Accept: "application/vnd.github+json" } });
      if (!res.ok) continue;
      repos = await res.json();
      if (Array.isArray(repos)) break;
    } catch (error) {
      if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
    }
  }

  if (!Array.isArray(repos)) throw new Error("GitHub activity is unavailable");
  const ordered = repos
    .filter((r) => !r.private && !r.fork && !r.archived)
    .sort((a, b) => (Date.parse(b.pushed_at) || 0) - (Date.parse(a.pushed_at) || 0));

  // The Netlify function caches commit dates. Local development and other hosts
  // use GitHub directly for the visible cards when that enrichment is absent.
  const visible = await Promise.all(
    ordered.slice(0, 6).map(async (repo) => {
      if (Object.hasOwn(repo, "last_commit_at")) return repo;
      try {
        const url = `https://api.github.com/repos/${encodeURIComponent(username)}/${encodeURIComponent(repo.name)}/commits?per_page=1`;
        const res = await fetch(url, { signal, headers: { Accept: "application/vnd.github+json" } });
        if (res.status === 404 || res.status === 409) return { ...repo, last_commit_at: null };
        if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
        const commits = await res.json();
        if (!Array.isArray(commits)) throw new Error("Invalid GitHub commits response");
        const date = commits[0]?.commit?.committer?.date;
        return { ...repo, last_commit_at: date && Number.isFinite(Date.parse(date)) ? date : null };
      } catch (error) {
        if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
        throw error;
      }
    }),
  );
  return [...visible, ...ordered.slice(6)];
}

const relativeFormat = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "3 days ago", "last month", ... */
export function timeAgo(iso, now = Date.now()) {
  const elapsed = now - new Date(iso).getTime();
  if (!Number.isFinite(elapsed)) return "date unavailable";
  const days = -Math.floor(Math.max(0, elapsed) / 86_400_000);
  if (Math.abs(days) < 1) return "today";
  if (Math.abs(days) < 30) return relativeFormat.format(days, "day");
  if (Math.abs(days) < 365) return relativeFormat.format(Math.round(days / 30), "month");
  return relativeFormat.format(Math.round(days / 365), "year");
}

/** Languages across a list of repos, most common first. */
export function languageCounts(repos) {
  const counts = new Map();
  repos.forEach((r) => r.language && counts.set(r.language, (counts.get(r.language) || 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}
