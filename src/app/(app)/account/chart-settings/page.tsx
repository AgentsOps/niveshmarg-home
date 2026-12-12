import type { Metadata } from "next";
import type { ReactNode } from "react";
import PageHeader from "@/components/shell/PageHeader";
import Button, { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Notice from "@/components/ui/Notice";
import { EXCHANGE_SESSIONS, MAX_SESSION_DAYS, MIN_SESSION_DAYS } from "@/gochart/features/sessions";
import {
  defaultChoices, MAX_LEVEL_WIDTH, MIN_LEVEL_WIDTH, MIN_PATTERN_OPACITY, PATTERN_KINDS,
} from "@/gochart/features/studyChoices";
import { EW_PARTS, ICT_PARTS, LEVEL_PARTS, MORE_PATTERN_PARTS, PA_PARTS, SMC_PARTS, WY_PARTS } from "@/gochart/features/studyParts";
import { authDb, requireUser } from "@/server/auth/dal";
import { loadStudyDefaults } from "@/server/chartSettings";
import { saveChartSettings } from "./actions";
import SettingRange from "./SettingRange";
import s from "./settings.module.css";

export const metadata: Metadata = { title: "Chart settings", robots: { index: false, follow: false } };

function Toggle({ name, checked, children }: { name: string; checked: boolean; children: ReactNode }) {
  return (
    <label className={s.toggle}>
      <input type="checkbox" name={name} defaultChecked={checked} />
      <span>{children}</span>
    </label>
  );
}

function StudyParts({ title, name, parts, values }: {
  title: string;
  name: string;
  parts: readonly { key: string; label: string }[];
  values: Record<string, boolean>;
}) {
  return (
    <details className={s.parts}>
      <summary>{title}</summary>
      <div className={s.options}>
        {parts.map((part) => (
          <Toggle key={part.key} name={`${name}.${part.key}`} checked={values[part.key]}>{part.label}</Toggle>
        ))}
      </div>
    </details>
  );
}

export default async function ChartSettingsPage({ searchParams }: PageProps<"/account/chart-settings">) {
  const user = await requireUser();
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const [profile, { saved }] = await Promise.all([loadStudyDefaults(db, user.id), searchParams]);
  const settings = profile?.choices ?? defaultChoices();

  return (
    <>
      <PageHeader
        title="Chart settings"
        lead="Choose which studies appear when you open a chart. These defaults follow your account."
        actions={<ButtonLink href="/go/chart" variant="secondary" icon="chart" prefetch={false}>Open chart</ButtonLink>}
      />
      {saved === "1" && <Notice tone="good">Chart defaults saved.</Notice>}
      {saved === "reset" && <Notice tone="good">Original chart defaults restored.</Notice>}
      <form action={saveChartSettings} key={profile?.revision} className={s.form}>
        <div className={s.grid}>
          <Card title="Smart Money Concepts">
            <Toggle name="smc" checked={settings.smc}>Show Smart Money Concepts and ICT</Toggle>
            <StudyParts title="Smart Money Concepts overlays" name="smcParts" parts={SMC_PARTS} values={settings.smcParts} />
            <StudyParts title="ICT overlays" name="ictParts" parts={ICT_PARTS} values={settings.ictParts} />
          </Card>
          <Card title="Chart patterns">
            <Toggle name="patterns" checked={settings.patterns}>Show chart patterns</Toggle>
            <SettingRange name="patternOpacity" label="Pattern line opacity" unit="%" min={MIN_PATTERN_OPACITY * 100} max={100} initial={Math.round(settings.patternOpacity * 100)} />
            <StudyParts title="Classic patterns" name="kinds" parts={PATTERN_KINDS} values={settings.kinds} />
            <StudyParts title="Additional patterns" name="kinds" parts={MORE_PATTERN_PARTS} values={settings.kinds} />
          </Card>
          <Card title="Price action and gaps">
            <Toggle name="priceAction" checked={settings.priceAction}>Show price action and gaps</Toggle>
            <StudyParts title="Price action overlays" name="paParts" parts={PA_PARTS} values={settings.paParts} />
          </Card>
          <Card title="Market cycles">
            <Toggle name="cycles" checked={settings.cycles}>Show market cycles</Toggle>
            <StudyParts title="Wyckoff structures and events" name="cycleParts" parts={WY_PARTS} values={settings.cycleParts} />
            <StudyParts title="Elliott waves" name="cycleParts" parts={EW_PARTS} values={settings.cycleParts} />
          </Card>
          <Card title="Key levels">
            <Toggle name="levels" checked={settings.levels}>Show key levels</Toggle>
            <SettingRange name="levelWidth" label="Level line width" unit=" px" min={MIN_LEVEL_WIDTH} max={MAX_LEVEL_WIDTH} initial={settings.levelWidth} />
            <StudyParts title="Key level overlays" name="levelParts" parts={LEVEL_PARTS} values={settings.levelParts} />
          </Card>
          <Card title="Exchange sessions">
            <Toggle name="sessions" checked={settings.sessions}>Show exchange sessions</Toggle>
            <SettingRange name="sessionDays" label="Sessions per exchange" min={MIN_SESSION_DAYS} max={MAX_SESSION_DAYS} initial={settings.sessionDays} />
            <StudyParts title="Exchanges" name="sessionParts" parts={EXCHANGE_SESSIONS} values={settings.sessionParts} />
          </Card>
          <Card title="Live signals">
            <Toggle name="arrows" checked={settings.arrows}>Show entry arrows</Toggle>
          </Card>
        </div>
        <div className={s.actions}>
          <Button type="submit">Save defaults</Button>
          <Button type="submit" name="operation" value="reset" variant="secondary" formNoValidate>Restore original defaults</Button>
        </div>
      </form>
    </>
  );
}
