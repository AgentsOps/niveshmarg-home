"use client";

import { useState, type ReactNode } from "react";
import { TABLE_PAGE_SIZE } from "@/lib/pagination";
import Pagination from "./Pagination";
import s from "./parts.module.css";

export default function PaginatedTable({ caption, head, rows }: {
  caption?: string;
  head: ReactNode;
  rows: ReactNode[];
}) {
  const [requestedPage, setPage] = useState(1);
  const [size, setSize] = useState<number>(TABLE_PAGE_SIZE);
  const last = Math.ceil(rows.length / size);
  const page = Math.min(requestedPage, last);
  const start = (page - 1) * size;

  return (
    <>
      <div className={s.tableWrap}>
        <table className={s.table}>
          {caption && <caption className={s.srOnly}>{caption}</caption>}
          {head}
          <tbody>{rows.slice(start, start + size)}</tbody>
        </table>
      </div>
      <Pagination
        label={caption ? `${caption} pages` : "Table pages"}
        page={page}
        size={size}
        onSizeChange={(nextSize) => { setSize(nextSize); setPage(1); }}
        total={rows.length}
        previous={page > 1 ? () => setPage(page - 1) : undefined}
        next={page < last ? () => setPage(page + 1) : undefined}
      />
    </>
  );
}
