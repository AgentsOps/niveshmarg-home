import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import LearnHub from "@/components/learn/LearnHub";
import s from "@/components/learn/learn.module.css";
import { Disclaimer, LearnShell, PatternCard } from "@/components/learn/parts";
import { CATEGORIES, PATTERNS, patternsIn } from "@/content/learn";
import { PAGES, pageJsonLd, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("learn");

export default function Page() {
  const items = PATTERNS.map((p) => ({
    slug: p.slug,
    category: p.category,
    bias: p.bias,
    text: [p.name, ...(p.aka ?? []), p.summary].join(" ").toLowerCase(),
    card: <PatternCard p={p} showCategory />,
  }));

  return (
    <LearnShell>
      <JsonLd data={pageJsonLd("learn")} />
      <section className={`${s.wrap} ${s.heroCenter}`}>
        <div className={s.eyebrow} data-reveal="">
          {PAGES.learn.name}
        </div>
        <h1 className={s.h1} data-reveal="" data-delay="80">
          Every pattern, marked on the chart.
        </h1>
        <p className={s.lead} data-reveal="" data-delay="140">
          Chart, candlestick, SMC, harmonic, Wyckoff, Elliott Wave, gap and price action patterns, each explained in
          short points with a marked chart: how to spot it, what confirms it, and where the entry, stop-loss and target
          usually go.
        </p>
        <Link href={PAGES.learnBasics.path} className={s.startLink} data-reveal="" data-delay="200">
          New to charts? Start with the basics →
        </Link>
        <div className={s.tiles}>
          {CATEGORIES.map((c) => (
            <Link key={c.slug} href={`/learn/${c.slug}`} className={`${s.glass} ${s.tile}`}>
              <span className={s.eyebrow}>{c.short}</span>
              <span className={s.tileTitle}>{c.name}</span>
              <span style={{ fontSize: "15px" }}>{c.intro}</span>
              <span className={s.tileMeta}>{patternsIn(c.slug).length} patterns →</span>
            </Link>
          ))}
        </div>
        <LearnHub items={items} />
      </section>
      <div className={s.wrap}>
        <Disclaimer />
      </div>
    </LearnShell>
  );
}
