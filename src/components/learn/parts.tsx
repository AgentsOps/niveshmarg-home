import Link from "next/link";
import type { ReactNode } from "react";
import MotionRoot from "@/components/MotionRoot";
import SiteFooter from "@/components/SiteFooter";
import SiteNav from "@/components/SiteNav";
import PatternDiagram from "@/components/learn/PatternDiagram";
import s from "@/components/learn/learn.module.css";
import { BIAS_LABEL, KIND_LABEL, getCategory, patternPath } from "@/content/learn";
import type { Pattern } from "@/content/learn/types";

/** Page frame for /learn: skin, background blobs, nav and footer. */
export function LearnShell({ children }: { children: ReactNode }) {
  return (
    <MotionRoot
      skin="Indigo sky"
      style={{ position: "relative", overflowX: "clip", fontSize: "17px", lineHeight: "1.55", color: "#3d3c5c" }}
    >
      <div
        data-blob=""
        className={s.blob}
        style={{
          top: "-260px",
          left: "-200px",
          width: "780px",
          height: "780px",
          background:
            "radial-gradient(circle,rgba(var(--acc-rgb,99,102,241),.18),rgba(var(--acc-rgb,99,102,241),0) 68%)",
        }}
      />
      <div
        data-blob=""
        className={s.blob}
        style={{
          top: "-60px",
          right: "-260px",
          width: "700px",
          height: "700px",
          background: "radial-gradient(circle,rgba(125,190,255,.22),rgba(125,190,255,0) 68%)",
        }}
      />
      <div style={{ position: "sticky", top: "12px", zIndex: 50 }}>
        <SiteNav active="learn" />
      </div>
      {children}
      <SiteFooter />
    </MotionRoot>
  );
}

export function Crumbs({ trail }: { trail: { name: string; path: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className={s.crumbs}>
      {trail.map((t, i) => (
        <span key={t.path} style={{ display: "contents" }}>
          {i > 0 && <span aria-hidden>/</span>}
          {i < trail.length - 1 ? (
            <Link href={t.path}>{t.name}</Link>
          ) : (
            <span aria-current="page" style={{ color: "#16153b" }}>
              {t.name}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Badges({ p, showCategory = false }: { p: Pattern; showCategory?: boolean }) {
  return (
    <div className={s.badges}>
      <span className={`${s.badge} ${s[p.bias]}`}>{BIAS_LABEL[p.bias]}</span>
      <span className={`${s.badge} ${s.plain}`}>{KIND_LABEL[p.kind]}</span>
      {p.candles && (
        <span className={`${s.badge} ${s.plain}`}>
          {p.candles} candle{p.candles > 1 ? "s" : ""}
        </span>
      )}
      {showCategory && <span className={`${s.badge} ${s.plain}`}>{getCategory(p.category)?.short}</span>}
    </div>
  );
}

export function PatternCard({ p, showCategory = false }: { p: Pattern; showCategory?: boolean }) {
  return (
    <Link href={patternPath(p)} className={`${s.glass} ${s.card}`}>
      <div className={s.thumb} aria-hidden>
        <PatternDiagram diagram={p.diagram} compact />
      </div>
      <div className={s.cardBody}>
        <span className={s.cardTitle}>{p.name}</span>
        <Badges p={p} showCategory={showCategory} />
        <span className={s.cardText}>{p.summary}</span>
      </div>
    </Link>
  );
}

export function Disclaimer() {
  return (
    <p className={s.disclaimer}>
      For education only. Patterns describe what has often happened, not what will happen, and every one of them fails
      some of the time. Nothing here is investment advice or a recommendation to buy or sell any security. Test any idea
      on paper first and size each trade so a loss is affordable.
    </p>
  );
}
