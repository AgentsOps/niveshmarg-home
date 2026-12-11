/** A coin's logo (CC0 icons in public/coins), or its first letter when there is none. */
import { coinBySymbol } from "@/lib/crypto/coins";
import s from "./ui.module.css";

export default function CoinIcon({ symbol, size = 32 }: { symbol: string; size?: number }) {
  const coin = coinBySymbol(symbol);
  if (!coin) {
    return (
      <span className={s.coinFallback} style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }} aria-hidden="true">
        {symbol.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- tiny local SVGs; next/image adds nothing here
  return <img className={s.coin} src={coin.icon} width={size} height={size} alt="" aria-hidden="true" />;
}
