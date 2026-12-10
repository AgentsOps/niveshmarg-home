import { CATEGORIES, getCategory } from "@/content/learn";
import { categoryShareText } from "@/lib/learnSeo";
import { renderShareImage } from "@/lib/shareImage";

export const alt = "Niveshmarg Edge pattern library";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: c.slug }));
}

export default async function Image({ params }: { params: Promise<{ category: string }> }) {
  const c = getCategory((await params).category) ?? CATEGORIES[0];
  return renderShareImage(categoryShareText(c));
}
