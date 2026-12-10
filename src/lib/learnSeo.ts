import type { Metadata } from "next";
import { BIAS_LABEL, KIND_LABEL, patternPath } from "@/content/learn";
import type { Category, Pattern } from "@/content/learn/types";
import { LOGO_URL, PAGES, SITE_NAME, absoluteUrl, breadcrumbListJsonLd, metadataFor } from "@/lib/seo";
import { SITE_URL } from "@/lib/nav";

const categoryPath = (c: Category) => `/learn/${c.slug}`;

export function patternTitle(p: Pattern) {
  if (p.category === "candlestick-patterns") return `${p.name} Candlestick Pattern Explained`;
  if (p.category === "smart-money-concepts") return `${p.name} in Smart Money Concepts (SMC)`;
  if (p.category === "harmonic-patterns") return `${p.name} Harmonic Pattern: Ratios and How to Trade It`;
  if (p.category === "wyckoff") return `${p.name} in the Wyckoff Method`;
  if (p.category === "elliott-wave") return `${p.name} in Elliott Wave Theory`;
  if (p.category === "gap-patterns") return `${p.name}: Gap Pattern Explained`;
  if (p.category === "price-action") return `${p.name} Setup: How to Spot and Trade It`;
  return `${p.name} Pattern: How to Spot and Trade It`;
}

export function categoryMetadata(c: Category): Metadata {
  return metadataFor({ path: categoryPath(c), title: c.title, description: c.description, keywords: c.keywords });
}

export function patternMetadata(p: Pattern, c: Category): Metadata {
  return metadataFor(
    {
      path: patternPath(p),
      title: patternTitle(p),
      description: p.summary,
      keywords: [p.name, ...(p.aka ?? []), `${p.name} pattern`, c.name, `${BIAS_LABEL[p.bias].toLowerCase()} pattern`],
    },
    { type: "article" },
  );
}

export const learnTrail = (c?: Category, p?: Pattern) => [
  { name: PAGES.learn.name, path: PAGES.learn.path },
  ...(c ? [{ name: c.name, path: categoryPath(c) }] : []),
  ...(p ? [{ name: p.name, path: patternPath(p) }] : []),
];

export function categoryJsonLd(c: Category, patterns: Pattern[]) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": `${absoluteUrl(categoryPath(c))}#webpage`,
      url: absoluteUrl(categoryPath(c)),
      name: `${c.title} | ${SITE_NAME}`,
      description: c.description,
      inLanguage: "en-IN",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: patterns.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: p.name,
          url: absoluteUrl(patternPath(p)),
        })),
      },
    },
    breadcrumbListJsonLd(learnTrail(c)),
  ];
}

export function patternJsonLd(p: Pattern, c: Category) {
  const url = absoluteUrl(patternPath(p));
  return [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      "@id": `${url}#article`,
      headline: patternTitle(p),
      description: p.summary,
      url,
      mainEntityOfPage: url,
      inLanguage: "en-IN",
      articleSection: c.name,
      keywords: [p.name, ...(p.aka ?? []), BIAS_LABEL[p.bias], KIND_LABEL[p.kind]].join(", "),
      learningResourceType: "Explanation",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: "Niveshmarg", logo: LOGO_URL },
    },
    breadcrumbListJsonLd(learnTrail(c, p)),
  ];
}

export const patternShareText = (p: Pattern, c: Category) => ({
  ogEyebrow: `${c.name.toUpperCase()} · ${BIAS_LABEL[p.bias].toUpperCase()} ${KIND_LABEL[p.kind].toUpperCase()}`,
  ogHeadline: p.name,
});

export const categoryShareText = (c: Category) => ({
  ogEyebrow: "PATTERN LIBRARY",
  ogHeadline: c.name,
});
