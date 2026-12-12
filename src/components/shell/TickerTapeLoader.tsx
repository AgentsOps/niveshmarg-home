/** Loads the top tickers on the server for the tape; the layout streams it in behind a placeholder. */
import { getActiveTickerTape } from "@/server/market/tickers";
import TickerTape from "./TickerTape";
import s from "./shell.module.css";

export default async function TickerTapeLoader() {
  return <TickerTape initial={await getActiveTickerTape()} />;
}

export function TickerTapeFallback() {
  return <div className={s.tape} aria-hidden="true" />;
}
