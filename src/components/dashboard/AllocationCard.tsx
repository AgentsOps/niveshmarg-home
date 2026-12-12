"use client";
/** The holdings' value split by coin or by category (smart contracts, payments, meme …). */
import { useState } from "react";
import Allocation, { type Slice } from "@/components/ui/Allocation";
import Card from "@/components/ui/Card";
import CoinIcon from "@/components/ui/CoinIcon";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { EmptyState } from "@/components/ui/States";
import { groupHoldings, type AllocationBy } from "@/lib/portfolio/allocation";
import { formatPrice } from "@/lib/format/numbers";

// the seven series colours, then grey for the rest
const SERIES = [1, 2, 3, 4, 5, 6, 7].map((n) => `var(--nm-series-${n})`);

export default function AllocationCard({ holdings }: { holdings: { symbol: string; value: number | null }[] }) {
  const [by, setBy] = useState<AllocationBy>("coin");
  const slices: Slice[] = groupHoldings(holdings, by).map((g, i) => ({
    key: g.key,
    label: g.label,
    value: g.value,
    colour: SERIES[Math.min(i, SERIES.length - 1)],
    icon: g.symbol ? <CoinIcon symbol={g.symbol} size={22} /> : undefined,
  }));
  return (
    <Card
      title="Allocation"
      subtitle="By value"
      actions={
        slices.length ? (
          <SegmentedControl
            label="Group by"
            size="sm"
            value={by}
            onChange={setBy}
            options={[
              { value: "coin", label: "Coin" },
              { value: "category", label: "Category" },
            ]}
          />
        ) : null
      }
    >
      {slices.length ? (
        <Allocation slices={slices} format={(v) => formatPrice(v, { decimals: 2 })} label={by === "coin" ? "Allocation by coin" : "Allocation by category"} />
      ) : (
        <EmptyState icon="portfolio" title="Nothing held">
          Your holdings&apos; split shows here once you record a buy.
        </EmptyState>
      )}
    </Card>
  );
}
