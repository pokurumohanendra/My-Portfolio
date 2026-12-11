// Keep a ProfilePage on the homepage and describe only the person elsewhere.
// Both forms are derived from the same original Person data in index.html.
export function schemaForPath(schema, pathname, siteUrl) {
  const person = schema["@type"] === "ProfilePage" ? schema.mainEntity : schema;
  if (!person || person["@type"] !== "Person") {
    throw new Error("Expected a Person or ProfilePage structured data object");
  }

  const { "@context": context, ...personData } = person;
  const schemaContext = schema["@context"] || context || "https://schema.org";
  if (pathname !== "/") return { "@context": schemaContext, ...personData };
  return {
    "@context": schemaContext,
    "@type": "ProfilePage",
    url: `${siteUrl.replace(/\/$/, "")}/`,
    mainEntity: personData,
  };
}
