"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { parsePageSize, TABLE_PAGE_SIZES, type TablePageSize } from "@/lib/pagination";
import { Select } from "./Field";
import s from "./parts.module.css";

export default function PageSizeSelect({ size, links, onChange }: {
  size: number;
  links?: Record<number, string>;
  onChange?: (size: TablePageSize) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <label className={s.pageSize}>
      {pending && <span hidden data-route-pending />}
      <span>Rows per page</span>
      <Select
        value={size}
        disabled={pending}
        onChange={(event) => {
          const size = parsePageSize(event.currentTarget.value);
          if (onChange) onChange(size);
          else if (links?.[size]) start(() => router.push(links[size], { scroll: false }));
        }}
      >
        {TABLE_PAGE_SIZES.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
      </Select>
    </label>
  );
}
