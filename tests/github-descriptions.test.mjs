import test from "node:test";
import assert from "node:assert/strict";
import { githubDescription } from "../src/data/githubDescriptions.js";

test("provides project-specific descriptions for repositories with sparse content", () => {
  assert.match(githubDescription({ name: "The-World-Oasis-Admin-Website" }), /cabins and bookings/);
  assert.match(githubDescription({ name: "The-World_Oasis-Custmer-Website" }), /cabin reservation/);
  assert.match(githubDescription({ name: "Use-Popcorn", description: "short" }), /OMDb API/);
});

test("uses GitHub descriptions or a fallback for other repositories", () => {
  assert.equal(githubDescription({ name: "Other", description: "  A useful project.  " }), "A useful project.");
  assert.match(githubDescription({ name: "Other", description: "  " }), /explore the source code/);
});
