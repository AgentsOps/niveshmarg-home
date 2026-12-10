import type { MetadataRoute } from "next";
import { CATEGORIES, PATTERNS, patternPath } from "@/content/learn";
import { PAGES, absoluteUrl } from "@/lib/seo";

// Canonical URLs only, in the same shape as the previous site's sitemap
// (loc, lastmod, changefreq, priority). Redirected /features/* URLs are left out.
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const pages = Object.values(PAGES).map((page) => ({
    url: absoluteUrl(page.path),
    lastModified,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));
  const categories = CATEGORIES.map((c) => ({
    url: absoluteUrl(`/learn/${c.slug}`),
    lastModified,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));
  const patterns = PATTERNS.map((p) => ({
    url: absoluteUrl(patternPath(p)),
    lastModified,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));
  return [...pages, ...categories, ...patterns];
}
