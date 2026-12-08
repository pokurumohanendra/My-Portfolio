// Portfolio descriptions for repositories whose GitHub descriptions are missing
// or too brief. Other repositories continue to use their GitHub descriptions.
const descriptions = {
  "The-World-Oasis-Admin-Website":
    "A React dashboard for managing cabins and bookings, guest check-in and check-out, and hospitality analytics, backed by Supabase.",
  "The-World_Oasis-Custmer-Website":
    "A Next.js cabin reservation website where guests browse availability, sign in with Google, and manage bookings using shared Supabase data.",
  "Use-Popcorn":
    "A React movie app using the OMDb API to search films, view details, rate titles, and save a watched list in local storage.",
};

export function githubDescription(repo) {
  return descriptions[repo.name] || repo.description?.trim() ||
    "Open the repository to explore the source code and implementation details.";
}
