"use client";
/** Refreshes the page's server data every few seconds while `active` (a sync is due or running). */
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function AutoRefresh({ active, everyMs = 3000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(t);
  }, [active, everyMs, router]);
  return null;
}
