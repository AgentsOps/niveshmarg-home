"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

export function isChartHref(href: ComponentProps<typeof Link>["href"]) {
  const path = typeof href === "string" ? href.split(/[?#]/, 1)[0] : href.pathname;
  return path === "/go/chart" || Boolean(path?.startsWith("/go/chart/"));
}

function RoutePending() {
  const { pending } = useLinkStatus();
  return pending ? <span hidden data-route-pending /> : null;
}

export default function NavigationLink({ children, ...props }: ComponentProps<typeof Link>) {
  const chart = isChartHref(props.href);
  return (
    <Link {...props} target={chart ? "_blank" : props.target} rel={chart ? "noopener noreferrer" : props.rel} prefetch={chart ? false : props.prefetch}>
      {children}
      {!chart && <RoutePending />}
    </Link>
  );
}
