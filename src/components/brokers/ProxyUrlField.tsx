import type { ChangeEventHandler } from "react";
import { Field, Input } from "@/components/ui/Field";
import { MAX_BROKER_PROXY_URL } from "@/lib/brokers/brokers";

export default function ProxyUrlField({ onChange }: { onChange?: ChangeEventHandler<HTMLInputElement> }) {
  return (
    <Field
      label="Proxy URL (optional)"
      hint="Use a server-approved HTTP(S) proxy. Leave blank to use the server default."
    >
      <Input
        name="proxyUrl"
        type="password"
        placeholder="http://proxy.example:8080"
        autoComplete="new-password"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={MAX_BROKER_PROXY_URL}
        onChange={onChange}
      />
    </Field>
  );
}
