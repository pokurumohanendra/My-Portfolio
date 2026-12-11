import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { siteConfig } from "../../config/site.config";
import { schemaForPath } from "../../lib/profileSchema.js";

/** Seo: per-page title, description and canonical URL (defaults come from site.config). */
export default function Seo({ title, description, noindex = false }) {
  const { pathname } = useLocation();
  const fullTitle = title ? `${title} | ${siteConfig.displayName}` : siteConfig.seo.title;
  const text = description || siteConfig.seo.description;
  const canonicalPath = pathname === "/" ? "/" : `${pathname.replace(/\/+$/, "")}/`;
  const url = siteConfig.siteUrl.replace(/\/$/, "") + canonicalPath;
  const image = siteConfig.siteUrl.replace(/\/$/, "") + siteConfig.seo.image;

  useEffect(() => {
    const schemaScript = document.getElementById("profile-page-schema");
    if (schemaScript) {
      const schema = JSON.parse(schemaScript.textContent);
      schemaScript.textContent = JSON.stringify(schemaForPath(schema, pathname, siteConfig.siteUrl));
    }
    document.title = fullTitle;
    const setContent = (selector, content) => {
      document.head.querySelector(selector)?.setAttribute("content", content);
    };
    document.head.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
    setContent('meta[name="description"]', text);
    setContent('meta[name="robots"]', noindex ? "noindex, follow" : "index, follow");
    setContent('meta[property="og:title"]', fullTitle);
    setContent('meta[property="og:description"]', text);
    setContent('meta[property="og:url"]', url);
    setContent('meta[property="og:image"]', image);
    setContent('meta[name="twitter:title"]', fullTitle);
    setContent('meta[name="twitter:description"]', text);
    setContent('meta[name="twitter:image"]', image);
  }, [fullTitle, text, url, image, noindex, pathname]);

  return null;
}
