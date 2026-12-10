import type { Metadata } from "next";
import { notFound } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import s from "@/components/learn/learn.module.css";
import { Crumbs, Disclaimer, LearnShell, PatternCard } from "@/components/learn/parts";
import { CATEGORIES, getCategory, groupsFor, patternsIn } from "@/content/learn";
import { categoryJsonLd, categoryMetadata, learnTrail } from "@/lib/learnSeo";

type Props = { params: Promise<{ category: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = getCategory((await params).category);
  return c ? categoryMetadata(c) : {};
}

export default async function Page({ params }: Props) {
  const c = getCategory((await params).category);
  if (!c) notFound();
  const patterns = patternsIn(c.slug);

  return (
    <LearnShell>
      <JsonLd data={categoryJsonLd(c, patterns)} />
      <section className={`${s.wrap} ${s.hero}`}>
        <Crumbs trail={learnTrail(c)} />
        <h1 className={s.h1}>{c.name}</h1>
        <p className={s.lead}>{c.intro}</p>
      </section>
      {groupsFor(c.slug).map((g) => {
        const list = patterns.filter(g.match);
        if (!list.length) return null;
        return (
          <section key={g.title} className={`${s.wrap} ${s.section}`}>
            <h2 className={s.h2}>{g.title}</h2>
            {g.intro && <p className={s.groupIntro}>{g.intro}</p>}
            <div className={s.grid}>
              {list.map((p) => (
                <PatternCard key={p.slug} p={p} />
              ))}
            </div>
          </section>
        );
      })}
      <div className={s.wrap}>
        <Disclaimer />
      </div>
    </LearnShell>
  );
}
