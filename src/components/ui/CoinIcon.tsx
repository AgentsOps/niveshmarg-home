/** A coin's logo (local CC0 SVGs in public/coins, or catalogue icon URL), or its initial letter fallback. */
import { coinBySymbol } from "@/lib/crypto/coins";
import s from "./ui.module.css";

export default function CoinIcon({ symbol, iconUrl, size = 32 }: { symbol: string; iconUrl?: string | null; size?: number }) {
  const coin = coinBySymbol(symbol);
  const src = coin?.icon ?? (iconUrl && /^https:\/\/|^\/coins\//.test(iconUrl) ? iconUrl : null);
  if (!src) {
    return (
      <span className={s.coinFallback} style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }} aria-hidden="true">
        {symbol.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- tiny coin icons; external/local SVGs/PNGs
  return <img className={s.coin} src={src} width={size} height={size} alt="" aria-hidden="true" loading="lazy" />;
}
