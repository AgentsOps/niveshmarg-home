/** How to create a key the app can use on one exchange, and this server's IP for its whitelist. */
import { BROKERS, type BrokerId } from "@/lib/brokers/brokers";
import s from "./brokers.module.css";

export function EgressIp({ ip, label = "Direct outgoing IP" }: { ip: string | null; label?: string }) {
  return (
    <p className={s.ip}>
      {label}: {ip ? <code>{ip}</code> : <span className={s.muted}>couldn&apos;t be looked up; ask an admin</span>}
    </p>
  );
}

export default function KeySteps({ broker, ip }: { broker: BrokerId; ip: string | null }) {
  const info = BROKERS[broker];
  return (
    <>
      <ol className={s.steps} aria-label={`Creating a ${info.name} API key`}>
        {info.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
        <li>
          <a href={info.keyPage} target="_blank" rel="noopener noreferrer">
            Open {info.name}
          </a>
        </li>
      </ol>
      {info.ipWhitelist !== "unknown" ? <EgressIp ip={ip} label={broker === "delta" ? "Outgoing IP for Delta" : undefined} /> : null}
    </>
  );
}
