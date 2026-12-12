/**
 * A table from a column list. Works on the server (no state); for sorting, a client parent passes
 * `sort` and `onSort`. Columns can hide on narrow screens; rows can be clickable.
 */
import type { ReactNode } from "react";
import { TABLE_PAGE_SIZE } from "@/lib/pagination";
import PaginatedTable from "./PaginatedTable";
import { Skeleton } from "./States";
import s from "./parts.module.css";

export interface Column<Row> {
  key: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  align?: "left" | "right" | "center";
  /** Hide below this width: "md" under 720px, "lg" under 1024px. */
  hideBelow?: "md" | "lg";
  sortable?: boolean;
  width?: number | string;
  /** Visually hidden header (e.g. an actions column). */
  srHeader?: boolean;
}

export interface SortState {
  key: string;
  dir: "asc" | "desc";
}

export default function DataTable<Row>({
  columns,
  rows,
  rowKey,
  sort,
  onSort,
  onRowClick,
  rowClassName,
  loading,
  empty,
  caption,
  paginate = true,
}: {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string | number;
  sort?: SortState;
  onSort?: (key: string) => void;
  onRowClick?: (row: Row) => void;
  rowClassName?: (row: Row) => string | undefined;
  /** Shows this many skeleton rows instead of the rows. */
  loading?: number;
  empty?: ReactNode;
  caption?: string;
  /** Set false if the route already supplies a page of rows. */
  paginate?: boolean;
}) {
  const hide = (c: Column<Row>) => (c.hideBelow === "md" ? s.hideMd : c.hideBelow === "lg" ? s.hideLg : "");
  const align = (c: Column<Row>) => (c.align === "right" ? s.right : c.align === "center" ? s.center : "");
  const head = (
    <thead>
      <tr>
        {columns.map((c) => {
          const sorted = sort?.key === c.key ? sort.dir : undefined;
          return (
            <th
              key={c.key}
              scope="col"
              className={`${hide(c)} ${align(c)}`}
              style={c.width ? { width: c.width } : undefined}
              aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : c.sortable && onSort ? "none" : undefined}
            >
              {c.srHeader ? (
                <span className={s.srOnly}>{c.header}</span>
              ) : c.sortable && onSort ? (
                <button type="button" className={s.sortBtn} onClick={() => onSort(c.key)}>
                  {c.header}
                  <span aria-hidden="true" className={s.sortMark}>
                    {sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : "↕"}
                  </span>
                </button>
              ) : (
                c.header
              )}
            </th>
          );
        })}
      </tr>
    </thead>
  );
  const renderedRows = loading ? [] : rows.map((row) => (
    <tr
      key={rowKey(row)}
      className={`${onRowClick ? s.clickable : ""} ${rowClassName?.(row) ?? ""}`}
      onClick={onRowClick ? () => onRowClick(row) : undefined}
    >
      {columns.map((c) => (
        <td key={c.key} className={`${hide(c)} ${align(c)}`}>
          {c.cell(row)}
        </td>
      ))}
    </tr>
  ));
  if (paginate && !loading && rows.length > TABLE_PAGE_SIZE) {
    return <PaginatedTable key={JSON.stringify([sort, rowKey(rows[0])])} caption={caption} head={head} rows={renderedRows} />;
  }
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        {caption ? <caption className={s.srOnly}>{caption}</caption> : null}
        {head}
        <tbody>
          {loading
            ? Array.from({ length: loading }, (_, i) => (
                <tr key={`sk${i}`}>
                  {columns.map((c) => (
                    <td key={c.key} className={hide(c)}>
                      <Skeleton width={c.srHeader ? 20 : "70%"} />
                    </td>
                  ))}
                </tr>
              ))
            : renderedRows}
          {!loading && rows.length === 0 && empty ? (
            <tr>
              <td colSpan={columns.length} className={s.emptyCell}>
                {empty}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
