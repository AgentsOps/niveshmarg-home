"use client";

import { useState } from "react";
import s from "./settings.module.css";

export default function SettingRange({ name, label, min, max, initial, unit = "" }: {
  name: string;
  label: string;
  min: number;
  max: number;
  initial: number;
  unit?: string;
}) {
  const [value, setValue] = useState(initial);

  return (
    <div className={s.range}>
      <label htmlFor={name}>{label}</label>
      <span className={s.rangeValue} aria-hidden="true">{value}{unit}</span>
      <input
        id={name}
        name={name}
        type="range"
        min={min}
        max={max}
        defaultValue={initial}
        aria-valuetext={unit ? `${value}${unit}` : undefined}
        onInput={(event) => setValue(event.currentTarget.valueAsNumber)}
      />
    </div>
  );
}
