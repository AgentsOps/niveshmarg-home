/** /dashboard/transactions: the user's buys and sells, with filters, totals and a CSV export. */
import type { Metadata } from "next";
import { AddTransactionButton } from "@/components/portfolio/TransactionButtons";
import TransactionsTable, { tradeTotal } from "@/components/portfolio/TransactionsTable";
import s from "@/components/portfolio/portfolio.module.css";
import PageHeader from "@/components/shell/PageHeader";
import Button, { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { Field, Input, Select } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import { StatGrid } from "@/components/ui/Layout";
import { EmptyState } from "@/components/ui/States";
import StatTile from "@/components/ui/StatTile";
import ui from "@/components/ui/ui.module.css";
import { COINS } from "@/lib/crypto/coins";
import { formatPrice } from "@/lib/format/numbers";
import { applyFilter, filterQuery, parseFilter } from "@/lib/portfolio/filters";
import { requireUser } from "@/server/auth/dal";
import { loadPortfolio } from "@/server/portfolio/load";

export const metadata: Metadata = {
  title: "Transactions",
  robots: { index: false, follow: false },
};

export default async function TransactionsPage({ searchParams }: PageProps<"/dashboard/transactions">) {
  const user = await requireUser();
  const filter = parseFilter(await searchParams);
  const { trades, prices } = await loadPortfolio(user.id);
  const rows = applyFilter(trades, filter);
  const filtered = rows.length !== trades.length;
  const buys = rows.filter((t) => t.side === "buy");
  const sells = rows.filter((t) => t.side === "sell");
  const sum = (list: typeof rows, f: (t: (typeof rows)[number]) => number) => list.reduce((a, t) => a + f(t), 0);
  const add = <AddTransactionButton trades={trades} prices={prices} />;
  const query = filterQuery(filter.values);

  return (
    <>
      <PageHeader
        title="Transactions"
        lead="Every buy and sell you've recorded. Your holdings and returns are worked out from these."
        actions={
          <>
            {trades.length ? (
              <a className={`${ui.btn} ${ui.secondary}`} href={`/api/dashboard/transactions${query}`} download>
                <Icon name="download" size={18} />
                Export CSV
              </a>
            ) : null}
            {add}
          </>
        }
      />

      {!trades.length ? (
        <Card>
          <EmptyState icon="transactions" title="No transactions yet" action={add}>
            Record a buy to start tracking your holdings.
          </EmptyState>
        </Card>
      ) : (
        <>
          <Card>
            <form method="get" className={s.filters} role="search" aria-label="Filter transactions">
              <Field label="Coin">
                <Select name="coin" defaultValue={filter.values.coin}>
                  <option value="">All coins</option>
                  {COINS.map((c) => (
                    <option key={c.symbol} value={c.symbol}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Type">
                <Select name="side" defaultValue={filter.values.side}>
                  <option value="">Buys and sells</option>
                  <option value="buy">Buys</option>
                  <option value="sell">Sells</option>
                </Select>
              </Field>
              <Field label="From">
                <Input name="from" type="date" defaultValue={filter.values.from} />
              </Field>
              <Field label="To">
                <Input name="to" type="date" defaultValue={filter.values.to} />
              </Field>
              <div className={s.filterActions}>
                <Button type="submit" variant="primary">
                  Apply
                </Button>
                {filtered || query ? (
                  <ButtonLink href="/dashboard/transactions" variant="ghost">
                    Clear
                  </ButtonLink>
                ) : null}
              </div>
            </form>
          </Card>

          <StatGrid>
            <StatTile label={filtered ? "Transactions shown" : "Transactions"} value={filtered ? `${rows.length} of ${trades.length}` : rows.length} />
            <StatTile label="Bought" value={formatPrice(sum(buys, tradeTotal), { decimals: 2 })} foot={`${buys.length} ${buys.length === 1 ? "buy" : "buys"}, fees included`} />
            <StatTile label="Sold" value={formatPrice(sum(sells, tradeTotal), { decimals: 2 })} foot={`${sells.length} ${sells.length === 1 ? "sell" : "sells"}, after fees`} />
            <StatTile label="Fees" value={formatPrice(sum(rows, (t) => t.fee), { decimals: 2 })} />
          </StatGrid>

          <Card flush>
            {rows.length ? (
              <TransactionsTable rows={rows} trades={trades} prices={prices} />
            ) : (
              <EmptyState icon="search" title="No transactions match" action={<ButtonLink href="/dashboard/transactions" variant="secondary" size="sm">Clear filters</ButtonLink>}>
                Try another coin, type or dates.
              </EmptyState>
            )}
          </Card>
        </>
      )}
    </>
  );
}
