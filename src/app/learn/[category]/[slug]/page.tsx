import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import PatternDiagram, { TONES } from "@/components/learn/PatternDiagram";
import PatternSidebar, { type SidebarGroup } from "@/components/learn/PatternSidebar";
import s from "@/components/learn/learn.module.css";
import { Badges, Crumbs, Disclaimer, LearnShell, PatternCard } from "@/components/learn/parts";
import { CATEGORIES, PATTERNS, getCategory, getPattern, patternPath } from "@/content/learn";
import type { Diagram } from "@/content/learn/types";
import { learnTrail, patternJsonLd, patternMetadata } from "@/lib/learnSeo";

type Props = { params: Promise<{ category: string; slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return PATTERNS.map((p) => ({ category: p.category, slug: p.slug }));
}

async function load(params: Props["params"]) {
  const { category, slug } = await params;
  const p = getPattern(category, slug);
  const c = getCategory(category);
  return p && c ? { p, c } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load(params);
  return found ? patternMetadata(found.p, found.c) : {};
}

/** Every pattern, grouped by category and sorted by name, for the sidebar. */
const SIDEBAR: SidebarGroup[] = CATEGORIES.map((c) => ({
  slug: c.slug,
  name: c.name,
  items: PATTERNS.filter((p) => p.category === c.slug)
    .map((p) => ({
      name: p.name,
      href: patternPath(p),
      bias: p.bias,
      text: [p.name, ...(p.aka ?? [])].join(" ").toLowerCase(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name)),
}));

function Figure({ diagram, title }: { diagram: Diagram; title: string }) {
  return (
    <figure className={`${s.glass} ${s.figure}`}>
      <div className={`${s.thumb} ${s.chartScroll}`}>
        <PatternDiagram diagram={diagram} />
      </div>
      <figcaption>
        <span className={s.figTitle}>{title}</span>
        {diagram.marks.some((m) => m.t === "level") && (
          <span className={s.legend} aria-hidden>
            <span style={{ color: TONES.acc }}>
              <i /> Entry
            </span>
            <span style={{ color: TONES.bear }}>
              <i /> Stop-loss
            </span>
            <span style={{ color: TONES.bull }}>
              <i /> Target
            </span>
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function Points({ title, items, warn = false }: { title: string; items: string[]; warn?: boolean }) {
  return (
    <div className={`${s.glass} ${s.pointCard} ${warn ? s.warn : ""}`}>
      <h3>{title}</h3>
      <ul>
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export default async function Page({ params }: Props) {
  const found = await load(params);
  if (!found) notFound();
  const { p, c } = found;
  const related = p.related
    .map((slug) => PATTERNS.find((x) => x.slug === slug))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <LearnShell>
      <JsonLd data={patternJsonLd(p, c)} />
      <div className={s.docLayout}>
        <PatternSidebar groups={SIDEBAR} current={patternPath(p)} />
        <div className={s.docMain}>
          <article>
            <header className={`${s.wrap} ${s.hero}`}>
              <Crumbs trail={learnTrail(c, p)} />
              <h1 className={s.h1}>{p.name}</h1>
              {p.aka?.length ? <p className={s.aka}>Also called: {p.aka.join(", ")}</p> : null}
              <Badges p={p} />
              <p className={s.lead}>{p.summary}</p>
            </header>

            <section className={s.wrap}>
              <div className={s.figureRow}>
                {p.altDiagram ? (
                  <>
                    <Figure diagram={p.diagram} title="Bullish" />
                    <Figure diagram={p.altDiagram} title="Bearish" />
                  </>
                ) : (
                  <Figure diagram={p.diagram} title="Marked chart" />
                )}
              </div>
            </section>

            <section className={`${s.wrap} ${s.section}`}>
              <div className={s.points}>
                <Points title="How to spot it" items={p.identify} />
                <Points title="What it means" items={p.psychology} />
                <Points title="What confirms it" items={p.confirmation} />
                <Points title="When it fails" items={p.invalidation} warn />
              </div>
            </section>

            <section className={`${s.wrap} ${s.section}`}>
              <h2 className={s.h2}>How traders use it</h2>
              <div className={s.trade}>
                {(
                  [
                    ["Entry", p.trade.entry, TONES.acc],
                    ["Stop-loss", p.trade.stopLoss, TONES.bear],
                    ["Target", p.trade.target, TONES.bull],
                  ] as const
                ).map(([label, text, color]) => (
                  <div key={label} className={`${s.glass} ${s.tradeCard}`} style={{ ["--c" as string]: color }}>
                    <span className={s.tradeLabel}>{label}</span>
                    <p>{text}</p>
                  </div>
                ))}
              </div>
            </section>

            {p.inEdge && (
              <section className={`${s.wrap} ${s.section}`}>
                <div className={s.callout}>
                  <div>
                    <span className={s.eyebrow}>In Niveshmarg Edge</span>
                    <p>{p.inEdge.text}</p>
                  </div>
                  <Link href={p.inEdge.href} className={s.cta}>
                    {p.inEdge.label} →
                  </Link>
                </div>
              </section>
            )}

            {related.length > 0 && (
              <section className={`${s.wrap} ${s.section}`}>
                <h2 className={s.h2}>Related patterns</h2>
                <div className={s.grid}>
                  {related.map((r) => (
                    <PatternCard key={r.slug} p={r} showCategory={r.category !== p.category} />
                  ))}
                </div>
              </section>
            )}
          </article>
          <div className={s.wrap}>
            <Disclaimer />
          </div>
        </div>
      </div>
    </LearnShell>
  );
}
