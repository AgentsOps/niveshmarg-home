"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { Field, Input } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import s from "./journal.module.css";

export default function JournalSymbolSelect({
  symbols,
  symbol,
  exactSymbol,
}: {
  symbols: string[];
  symbol: string;
  exactSymbol: string;
}) {
  const listId = useId();
  const [selected, setSelected] = useState({ value: exactSymbol || symbol, exact: Boolean(exactSymbol) });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const term = query.trim().toUpperCase();
  const options = term ? symbols.filter((option) => option.includes(term)) : ["", ...symbols];

  useEffect(() => {
    if (open && active >= 0) {
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [active, listId, open]);

  function close() {
    setOpen(false);
    setQuery("");
    setActive(-1);
  }

  function choose(value: string) {
    setSelected({ value, exact: true });
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => {
        if (!options.length) return -1;
        if (index < 0) return step === 1 ? 0 : options.length - 1;
        return (index + step + options.length) % options.length;
      });
    } else if (open && event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (open && event.key === "Enter" && (active >= 0 || term)) {
      event.preventDefault();
      const choice = options[Math.max(active, 0)];
      if (choice !== undefined) choose(choice);
    }
  }

  return (
    <div className={s.symbolSelect}>
      <Field label="Symbol">
        <Input
          className={s.symbolInput}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={open ? "Search symbols" : "All symbols"}
          value={open ? query : selected.value}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={close}
          onChange={(event) => {
            setOpen(true);
            setQuery(event.target.value);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
        />
      </Field>
      <Icon name="expand" size={14} className={s.symbolChevron} />
      <input type="hidden" name={selected.exact ? "exactSymbol" : "symbol"} value={selected.value} />
      {open && (
        <ul id={listId} role="listbox" aria-label="Symbols" className={s.symbolOptions}>
          {options.length === 0 && <li role="presentation">No matching symbols</li>}
          {options.map((option, index) => (
            <li
              key={option}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={selected.value === option}
              data-active={active === index}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option)}
            >
              {option || "All symbols"}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
