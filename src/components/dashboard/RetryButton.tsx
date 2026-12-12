"use client";
/** Loads the page's server data again (after a widget failed to load). */
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import Button from "@/components/ui/Button";

export default function RetryButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="secondary" icon="refresh" disabled={pending} onClick={() => start(() => router.refresh())}>
      {pending ? "Trying…" : "Try again"}
    </Button>
  );
}
