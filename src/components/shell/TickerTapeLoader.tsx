/** Loads the tickers on the server for the tape; the layout streams it in behind a placeholder. */
import { getMarketTickers } from "@/server/market/tickers";
import TickerTape from "./TickerTape";
import s from "./shell.module.css";

export default async function TickerTapeLoader() {
  return <TickerTape initial={await getMarketTickers()} />;
}

export function TickerTapeFallback() {
  return <div className={s.tape} aria-hidden="true" />;
}
