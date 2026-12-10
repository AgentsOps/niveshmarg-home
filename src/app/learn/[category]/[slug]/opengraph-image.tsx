import { PATTERNS, getCategory, getPattern } from "@/content/learn";
import { patternShareText } from "@/lib/learnSeo";
import { renderShareImage } from "@/lib/shareImage";

export const alt = "Marked chart pattern explained by Niveshmarg Edge";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return PATTERNS.map((p) => ({ category: p.category, slug: p.slug }));
}

export default async function Image({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params;
  const p = getPattern(category, slug) ?? PATTERNS[0];
  const c = getCategory(p.category)!;
  return renderShareImage(patternShareText(p, c));
}
