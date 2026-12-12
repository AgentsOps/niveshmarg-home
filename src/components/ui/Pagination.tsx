import { TABLE_PAGE_SIZE, type TablePageSize } from "@/lib/pagination";
import PageSizeSelect from "./PageSizeSelect";
import Button, { ButtonLink } from "./Button";
import s from "./parts.module.css";

type PageControl = string | (() => void);

export default function Pagination({ label, page, size, total, previous, next, sizeLinks, onSizeChange }: {
  label: string;
  page: number;
  size: number;
  total?: number;
  previous?: PageControl;
  next?: PageControl;
  sizeLinks?: Record<number, string>;
  onSizeChange?: (size: TablePageSize) => void;
}) {
  const showSize = Boolean(sizeLinks || onSizeChange) && (Boolean(previous || next) || size !== TABLE_PAGE_SIZE);
  if (!previous && !next && !showSize) return null;
  const start = (page - 1) * size;
  const count = total?.toLocaleString("en-IN");
  const range = total !== undefined && start < total
    ? `${(start + 1).toLocaleString("en-IN")}–${Math.min(start + size, total).toLocaleString("en-IN")} of ${count}`
    : `Page ${page.toLocaleString("en-IN")}`;

  return (
    <nav className={s.pagination} aria-label={label}>
      <span aria-live="polite">{range}</span>
      <div className={s.paginationLinks}>
        {showSize && <PageSizeSelect size={size} links={sizeLinks} onChange={onSizeChange} />}
        {typeof previous === "string" ? (
          <ButtonLink href={previous} scroll={false} prefetch={false} variant="secondary" size="sm">Previous</ButtonLink>
        ) : (
          <Button type="button" onClick={previous} disabled={!previous} variant="secondary" size="sm">Previous</Button>
        )}
        {typeof next === "string" ? (
          <ButtonLink href={next} scroll={false} prefetch={false} variant="secondary" size="sm">Next</ButtonLink>
        ) : (
          <Button type="button" onClick={next} disabled={!next} variant="secondary" size="sm">Next</Button>
        )}
      </div>
    </nav>
  );
}
