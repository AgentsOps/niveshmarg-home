"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { JOURNAL_PATH } from "@/lib/journal/filters";
import ManualTradeForm from "./ManualTradeForm";

export default function AddTradeDialog() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <ButtonLink
        href={`${JOURNAL_PATH}/new`}
        icon="plus"
        prefetch={false}
        aria-haspopup="dialog"
        aria-expanded={open}
        onNavigate={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
      >
        Add trade
      </ButtonLink>
      <Dialog open={open} onClose={close} title="Add trade" description="Record a closed trade in your journal." wide>
        <ManualTradeForm onCancel={close} />
      </Dialog>
    </>
  );
}
