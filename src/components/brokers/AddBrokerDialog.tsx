"use client";
/**
 * "Add broker": choose the exchange, follow its steps for a read-only key, enter label, key and
 * secret. The server checks the key with the exchange before saving it.
 */
import { useActionState, useState } from "react";
import { keepTyped } from "./keepTyped";
import Button from "@/components/ui/Button";
import Dialog, { dialogActionsClass } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import Notice from "@/components/ui/Notice";
import { BROKER_IDS, BROKERS, type BrokerId, type BrokerIps } from "@/lib/brokers/brokers";
import { addBrokerAction, type BrokerActionResult } from "@/server/brokers/actions";
import KeySteps from "./KeySteps";
import ProxyUrlField from "./ProxyUrlField";
import s from "./brokers.module.css";

function AddBroker({ onDone, ips }: { onDone: () => void; ips: BrokerIps }) {
  const [state, run, pending] = useActionState<BrokerActionResult, FormData>(addBrokerAction, {});
  const [broker, setBroker] = useState<BrokerId>("delta");
  const [customProxy, setCustomProxy] = useState(false);

  if (state.message) {
    return (
      <Dialog open onClose={onDone} title="Broker connected">
        <Notice tone="good">{state.message}</Notice>
        <div className={dialogActionsClass}>
          <Button onClick={onDone} autoFocus>
            Done
          </Button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog open onClose={onDone} title="Add broker" description="The app only reads your trade history. It never places orders or moves funds." wide>
      <form onSubmit={keepTyped(run)} className={s.form}>
        <Field label="Exchange">
          <Select name="broker" value={broker} onChange={(e) => setBroker(e.target.value as BrokerId)} autoFocus>
            {BROKER_IDS.map((id) => (
              <option key={id} value={id}>
                {BROKERS[id].name} · {BROKERS[id].markets}
              </option>
            ))}
          </Select>
        </Field>
        <KeySteps broker={broker} ip={ips[broker]} customProxy={customProxy} />
        <Field label="Label" hint="To tell your accounts apart, e.g. “Main” or “Scalping”.">
          <Input name="label" maxLength={60} autoComplete="off" placeholder={BROKERS[broker].name} />
        </Field>
        <Field label="API key">
          <Input name="apiKey" required autoComplete="off" spellCheck={false} autoCapitalize="off" />
        </Field>
        <Field label="API secret" hint="Stored encrypted. It's never shown again, here or to admins.">
          <Input name="apiSecret" type="password" required autoComplete="new-password" spellCheck={false} />
        </Field>
        <ProxyUrlField onChange={(event) => setCustomProxy(Boolean(event.currentTarget.value.trim()))} />
        {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
        <div className={dialogActionsClass}>
          <Button variant="secondary" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" busy={pending}>
            {pending ? `Connecting to ${BROKERS[broker].name}…` : "Connect & save"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function AddBrokerDialog({ ips, disabled }: { ips: BrokerIps; disabled?: boolean }) {
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        icon="plus"
        disabled={disabled}
        onClick={() => {
          setRound((r) => r + 1);
          setOpen(true);
        }}
      >
        Add broker
      </Button>
      {open ? <AddBroker key={round} ips={ips} onDone={() => setOpen(false)} /> : null}
    </>
  );
}
