"use client";
/** An admin's ⋯ menu on a connection: turn it off (it stops syncing) or back on. Keys are never shown. */
import { useState } from "react";
import ActionDialog from "@/components/admin/ActionDialog";
import Icon from "@/components/ui/Icon";
import Menu from "@/components/ui/Menu";
import btn from "@/components/ui/ui.module.css";
import type { ConnectionStatus } from "@/lib/brokers/brokers";
import { adminSetBrokerDisabledAction } from "@/server/brokers/actions";

export default function AdminConnectionActions({ conn }: { conn: { id: number; label: string; owner: string; status: ConnectionStatus } }) {
  const [open, setOpen] = useState(false);
  const off = conn.status === "disabled_by_admin";
  return (
    <>
      <Menu
        label={`Actions for ${conn.owner}'s ${conn.label}`}
        className={`${btn.iconBtn} ${btn.iconBtnPlain}`}
        items={[{ label: off ? "Turn on" : "Turn off", danger: !off, onSelect: () => setOpen(true) }]}
      >
        <Icon name="more" size={18} />
      </Menu>
      {open ? (
        <ActionDialog
          action={adminSetBrokerDisabledAction}
          fields={{ connectionId: String(conn.id), disabled: String(!off) }}
          title={off ? `Turn ${conn.owner}'s ${conn.label} back on?` : `Turn off ${conn.owner}'s ${conn.label}?`}
          text={
            off
              ? "It starts syncing again. Its key is the one the user saved."
              : "It stops syncing and the user can't resume it until an admin turns it back on. Their key and synced trades stay."
          }
          confirmLabel={off ? "Turn on" : "Turn off"}
          danger={!off}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
