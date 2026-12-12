"use client";
/** The ⋯ menu on one of the user's connections: replace key, pause or resume, remove. */
import { useActionState, useState, useTransition } from "react";
import { keepTyped } from "./keepTyped";
import ActionDialog from "@/components/admin/ActionDialog";
import Button from "@/components/ui/Button";
import Dialog, { dialogActionsClass } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import Menu from "@/components/ui/Menu";
import Notice from "@/components/ui/Notice";
import btn from "@/components/ui/ui.module.css";
import type { BrokerId, ConnectionStatus } from "@/lib/brokers/brokers";
import { BROKERS } from "@/lib/brokers/brokers";
import { changeBrokerProxyAction, removeBrokerAction, replaceKeyAction, setPausedAction, syncNowAction, type BrokerActionResult } from "@/server/brokers/actions";
import KeySteps, { EgressIp } from "./KeySteps";
import ProxyUrlField from "./ProxyUrlField";
import s from "./brokers.module.css";

export interface RowConnection {
  id: number;
  broker: BrokerId;
  label: string;
  status: ConnectionStatus;
}

function ReplaceKey({ conn, ip, onClose }: { conn: RowConnection; ip: string | null; onClose: () => void }) {
  const [state, run, pending] = useActionState<BrokerActionResult, FormData>(replaceKeyAction, {});
  return (
    <Dialog open onClose={onClose} title={`New key for ${conn.label}`} description={`The old key is deleted from this server once ${BROKERS[conn.broker].name} accepts the new one.`} wide>
      {state.message ? (
        <>
          <Notice tone="good">{state.message}</Notice>
          <div className={dialogActionsClass}>
            <Button onClick={onClose} autoFocus>
              Done
            </Button>
          </div>
        </>
      ) : (
        <form onSubmit={keepTyped(run)} className={s.form}>
          <input type="hidden" name="connectionId" value={conn.id} />
          <KeySteps broker={conn.broker} ip={ip} />
          <Field label="API key">
            <Input name="apiKey" required autoComplete="off" spellCheck={false} autoCapitalize="off" autoFocus />
          </Field>
          <Field label="API secret">
            <Input name="apiSecret" type="password" required autoComplete="new-password" spellCheck={false} />
          </Field>
          {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
          <div className={dialogActionsClass}>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" busy={pending}>
              {pending ? "Checking…" : "Check & save"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function ChangeProxy({ conn, ip, onClose }: { conn: RowConnection; ip: string | null; onClose: () => void }) {
  const [state, run, pending] = useActionState(changeBrokerProxyAction, {});
  return (
    <Dialog open onClose={onClose} title={`Proxy for ${conn.label}`} description="The app checks your saved key through the selected route before applying it.">
      {state.message ? (
        <>
          <Notice tone="good">{state.message}</Notice>
          <div className={dialogActionsClass}><Button onClick={onClose} autoFocus>Done</Button></div>
        </>
      ) : (
        <form onSubmit={keepTyped(run)} className={s.form}>
          <input type="hidden" name="connectionId" value={conn.id} />
          <EgressIp ip={ip} label="Default outgoing IP" />
          <ProxyUrlField />
          {state.error && <Notice tone="bad">{state.error}</Notice>}
          <div className={dialogActionsClass}>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" busy={pending}>{pending ? "Checking…" : "Check & save"}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

type Kind = "replace" | "proxy" | "pause" | "resume" | "remove";

export default function ConnectionActions({ conn, ip }: { conn: RowConnection; ip: string | null }) {
  const [open, setOpen] = useState<Kind | null>(null);
  const [note, setNote] = useState<BrokerActionResult | null>(null);
  const [, startSync] = useTransition();
  const adminOff = conn.status === "disabled_by_admin";
  const syncNow = () =>
    startSync(async () => {
      const form = new FormData();
      form.set("connectionId", String(conn.id));
      const result = await syncNowAction({}, form);
      // "Syncing now" shows in the row itself; anything else is said in a dialog
      if (result.error || !result.message?.startsWith("Syncing ")) setNote(result);
    });
  const items: { kind: Kind | "sync"; label: string; danger?: boolean }[] = [
    ...(conn.status === "active" ? [{ kind: "sync" as const, label: "Sync now" }] : []),
    { kind: "replace", label: "Replace key" },
    { kind: "proxy", label: "Change proxy" },
    ...(adminOff ? [] : conn.status === "paused" ? [{ kind: "resume" as const, label: "Resume syncing" }] : [{ kind: "pause" as const, label: "Pause syncing" }]),
    { kind: "remove", label: "Remove", danger: true },
  ];
  const fields = { connectionId: String(conn.id) };
  return (
    <>
      <Menu
        label={`Actions for ${conn.label}`}
        className={`${btn.iconBtn} ${btn.iconBtnPlain}`}
        items={items.map((i) => ({ label: i.label, danger: i.danger, onSelect: () => (i.kind === "sync" ? syncNow() : setOpen(i.kind)) }))}
      >
        <Icon name="more" size={18} />
      </Menu>
      {open === "replace" ? <ReplaceKey conn={conn} ip={ip} onClose={() => setOpen(null)} /> : null}
      {open === "proxy" ? <ChangeProxy conn={conn} ip={ip} onClose={() => setOpen(null)} /> : null}
      {note ? (
        <Dialog open onClose={() => setNote(null)} title={`Sync ${conn.label}`}>
          <Notice tone={note.error ? "bad" : "info"}>{note.error ?? note.message}</Notice>
          <div className={dialogActionsClass}>
            <Button onClick={() => setNote(null)} autoFocus>
              Done
            </Button>
          </div>
        </Dialog>
      ) : null}
      {open === "pause" || open === "resume" ? (
        <ActionDialog
          action={setPausedAction}
          fields={{ ...fields, paused: String(open === "pause") }}
          title={open === "pause" ? `Pause ${conn.label}?` : `Resume ${conn.label}?`}
          text={open === "pause" ? "Nothing syncs from this account until you resume it. Trades already synced stay." : "Syncing starts again from where it stopped."}
          confirmLabel={open === "pause" ? "Pause" : "Resume"}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "remove" ? (
        <ActionDialog
          action={removeBrokerAction}
          fields={fields}
          title={`Remove ${conn.label}?`}
          text={`Its API key is deleted from this server at once. To be safe, also delete the key on ${BROKERS[conn.broker].name}.`}
          confirmLabel="Remove"
          danger
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}
