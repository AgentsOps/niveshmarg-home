import Link from "next/link";
import type { ReactNode } from "react";
import JsonLd from "@/components/JsonLd";
import CandleAnatomy from "@/components/learn/CandleAnatomy";
import PatternDiagram from "@/components/learn/PatternDiagram";
import s from "@/components/learn/learn.module.css";
import { Crumbs, Disclaimer, LearnShell } from "@/components/learn/parts";
import { CATEGORIES, getPattern, patternPath, patternsIn } from "@/content/learn";
import { PAGES, absoluteUrl, breadcrumbListJsonLd, pageMetadata } from "@/lib/seo";
import { SITE_URL } from "@/lib/nav";

export const metadata = pageMetadata("learnBasics");

const TRAIL = [
  { name: PAGES.learn.name, path: PAGES.learn.path },
  { name: PAGES.learnBasics.name, path: PAGES.learnBasics.path },
];

const structure = getPattern("smart-money-concepts", "market-structure")!;
const rectangle = getPattern("chart-patterns", "rectangle")!;

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className={`${s.wrap} ${s.section}`}>
      <span className={s.eyebrow}>Step {n}</span>
      <h2 className={s.h2} style={{ marginTop: "10px" }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Points({ title, items, warn = false }: { title: string; items: ReactNode[]; warn?: boolean }) {
  return (
    <div className={`${s.glass} ${s.pointCard} ${warn ? s.warn : ""}`}>
      <h3>{title}</h3>
      <ul>
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

function Chart({ children, caption }: { children: ReactNode; caption: string }) {
  return (
    <figure className={`${s.glass} ${s.figure}`} style={{ maxWidth: "920px", marginBottom: "14px" }}>
      <div className={`${s.thumb} ${s.chartScroll}`}>{children}</div>
      <figcaption>
        <span className={s.figTitle}>{caption}</span>
      </figcaption>
    </figure>
  );
}

export default function Page() {
  const url = absoluteUrl(PAGES.learnBasics.path);
  return (
    <LearnShell>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Article",
            "@id": `${url}#article`,
            headline: PAGES.learnBasics.title,
            description: PAGES.learnBasics.description,
            url,
            mainEntityOfPage: url,
            inLanguage: "en-IN",
            learningResourceType: "Explanation",
            isPartOf: { "@id": `${SITE_URL}/#website` },
            publisher: { "@id": `${SITE_URL}/#organization` },
          },
          breadcrumbListJsonLd(TRAIL),
        ]}
      />
      <header className={`${s.wrap} ${s.hero}`}>
        <Crumbs trail={TRAIL} />
        <h1 className={s.h1}>Read a chart before you read a pattern.</h1>
        <p className={s.lead}>
          Every pattern in this library is built from five ideas: what a candle says, which way the trend runs, where
          support and resistance sit, what confirms a signal, and how much to risk. Ten minutes here makes every other
          page easier.
        </p>
      </header>

      <Section n={1} title="Reading a candle">
        <Chart caption="Anatomy of a candle">
          <CandleAnatomy />
        </Chart>
        <div className={s.points}>
          <Points
            title="The four prices"
            items={[
              "Each candle covers one period: one day on a daily chart, five minutes on a 5-minute chart.",
              "Open: the first traded price of the period. Close: the last.",
              "High and low: the highest and lowest prices traded during the period.",
            ]}
          />
          <Points
            title="Body and wicks"
            items={[
              "The body runs from the open to the close. Green means it closed higher than it opened; red means lower.",
              "Wicks (or shadows) reach the high and the low.",
              "A long body shows one side won clearly. A long wick shows a price that was tried and rejected.",
            ]}
          />
        </div>
      </Section>

      <Section n={2} title="Trend: which way is the market going?">
        <Chart caption="Uptrend: higher highs and higher lows">
          <PatternDiagram diagram={structure.diagram} />
        </Chart>
        <div className={s.points}>
          <Points
            title="Three states"
            items={[
              "Uptrend: each swing high and each swing low is higher than the one before.",
              "Downtrend: each swing high and each swing low is lower than the one before.",
              "Range: price moves sideways between roughly the same high and low.",
            ]}
          />
          <Points
            title="Why it matters"
            items={[
              "Reversal patterns only mean something when there is a trend to reverse.",
              "Continuation patterns only mean something inside a trend.",
              "Check a higher timeframe first: a daily uptrend outweighs a 15-minute dip.",
            ]}
          />
        </div>
        <p style={{ margin: "14px 0 0" }}>
          More on this in <Link href={patternPath(structure)}>Market Structure</Link>.
        </p>
      </Section>

      <Section n={3} title="Support and resistance">
        <Chart caption="Price held between support and resistance, then broke out">
          <PatternDiagram diagram={rectangle.diagram} />
        </Chart>
        <div className={s.points}>
          <Points
            title="What they are"
            items={[
              "Support: a price where falls have stopped before, because buyers stepped in.",
              "Resistance: a price where rises have stopped before, because sellers stepped in.",
              "They are zones, not exact lines. Mark the area where wicks and bodies cluster.",
            ]}
          />
          <Points
            title="How they behave"
            items={[
              "The more times a level has held, the more traders watch it.",
              "A clear close through a level often flips its role: old resistance becomes new support.",
              "Most patterns are judged by how price behaves at these levels.",
            ]}
          />
        </div>
      </Section>

      <Section n={4} title="Confirmation: wait for the market to agree">
        <div className={s.points}>
          <Points
            title="What confirms a signal"
            items={[
              "A candle close beyond the key level, not just a wick through it.",
              "The next candle moving in the signal's direction.",
              "Higher volume on the breakout or reversal candle.",
              "The signal appears at support or resistance and agrees with the higher-timeframe trend.",
            ]}
          />
          <Points
            title="Common traps"
            warn
            items={[
              "Acting on a pattern before it has finished forming.",
              "Trusting a single candle in the middle of a range.",
              "Seeing patterns everywhere on very low timeframes, where most are noise.",
              "Ignoring news and results, which can override any chart.",
            ]}
          />
        </div>
      </Section>

      <Section n={5} title="Risk: decide the loss before the trade">
        <div className={s.trade}>
          {(
            [
              ["Stop-loss", "The price that proves the idea wrong. Every pattern page shows where it usually goes."],
              ["Risk per trade", "A fixed small share of capital, often 0.5–2%. One loss should never hurt much."],
              [
                "Reward : risk",
                "Aim for a target at least twice as far as the stop, so a few losses are paid for by one win.",
              ],
            ] as const
          ).map(([label, text], i) => (
            <div
              key={label}
              className={`${s.glass} ${s.tradeCard}`}
              style={{ ["--c" as string]: ["#e5484d", "#4f46e5", "#12a150"][i] }}
            >
              <span className={s.tradeLabel}>{label}</span>
              <p>{text}</p>
            </div>
          ))}
        </div>
        <div className={`${s.glass} ${s.pointCard}`} style={{ marginTop: "14px" }}>
          <h3>Worked example: sizing a position</h3>
          <ul>
            <li>Capital ₹1,00,000. Risk 1% per trade, so the most you can lose is ₹1,000.</li>
            <li>Entry ₹500, stop-loss ₹490: you risk ₹10 per share.</li>
            <li>₹1,000 ÷ ₹10 = 100 shares, a position of ₹50,000.</li>
            <li>Target ₹520 gives ₹20 of reward for ₹10 of risk: 2 to 1.</li>
            <li>Brokerage, STT and other charges reduce the result, so include them in your plan.</li>
          </ul>
        </div>
      </Section>

      <section className={`${s.wrap} ${s.section}`}>
        <h2 className={s.h2}>Where to go next</h2>
        <div className={s.tiles} style={{ marginTop: 0 }}>
          {CATEGORIES.map((c) => (
            <Link key={c.slug} href={`/learn/${c.slug}`} className={`${s.glass} ${s.tile}`}>
              <span className={s.eyebrow}>{c.short}</span>
              <span className={s.tileTitle}>{c.name}</span>
              <span style={{ fontSize: "15px" }}>{c.intro}</span>
              <span className={s.tileMeta}>{patternsIn(c.slug).length} patterns →</span>
            </Link>
          ))}
        </div>
      </section>
      <div className={s.wrap}>
        <Disclaimer />
      </div>
    </LearnShell>
  );
}
