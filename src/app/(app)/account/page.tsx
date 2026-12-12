/** /account: who you are signed in as, your password, the theme, and the browsers signed in to your account. */
import type { Metadata } from "next";
import SignOutOthers from "@/components/account/SignOutOthers";
import PageHeader from "@/components/shell/PageHeader";
import { ThemePicker } from "@/components/shell/theme";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { dialogTextClass } from "@/components/ui/Dialog";
import { Grid, KeyValue, List, ListItem, Muted, Stack } from "@/components/ui/Layout";
import { describeUserAgent, formatAgo, formatDateTime } from "@/lib/auth/format";
import { authDb, getSession, requireUser } from "@/server/auth/dal";
import { listSessions } from "@/server/auth/store";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const user = await requireUser();
  const current = (await getSession())?.sessionId;
  const db = await authDb();
  const sessions = db ? await listSessions(db, user.id) : [];
  return (
    <>
      <PageHeader title="Account" lead="Your details are managed by an administrator. Ask one to change your name, email or role." />
      <Grid>
        <Card title="Profile" actions={<Avatar name={user.name} size={40} />}>
          <KeyValue
            items={[
              ["Name", user.name],
              ["Email", user.email],
              ["Role", <Badge key="r" tone={user.role === "admin" ? "brand" : "neutral"}>{user.role}</Badge>],
              ["Member since", formatDateTime(user.createdAt).replace(/,.*$/, "")],
              ["Last sign-in", formatDateTime(user.lastLoginAt)],
            ]}
          />
        </Card>
        <Card title="Password">
          <Stack>
            <p className={dialogTextClass}>Changing it signs out every other browser signed in to your account.</p>
            <ButtonLink href="/account/password?next=%2Faccount">Change password</ButtonLink>
          </Stack>
        </Card>
      </Grid>
      <Card title="Appearance" subtitle="For this browser. The chart follows the mode too.">
        <ThemePicker />
      </Card>
      <Card title="Brokers" subtitle="Delta Exchange India, Shark Exchange and CoinDCX">
        <Stack>
          <p className={dialogTextClass}>Connect your exchange accounts with a read-only API key to bring their trades into your journal.</p>
          <ButtonLink href="/account/brokers" variant="secondary" icon="link">
            Manage brokers
          </ButtonLink>
        </Stack>
      </Card>
      <Card title="Signed-in browsers" flush>
        <List label="Signed-in browsers">
          {sessions.map((s) => (
            <ListItem key={s.id} aside={`Active ${formatAgo(s.lastSeenAt).toLowerCase()}`}>
              <strong>{describeUserAgent(s.userAgent)}</strong>
              {s.id === current ? (
                <>
                  {" "}
                  <Badge tone="good">This browser</Badge>
                </>
              ) : null}
              <br />
              <Muted>
                {s.ip ? `${s.ip} · ` : ""}signed in {formatDateTime(s.createdAt)}
              </Muted>
            </ListItem>
          ))}
        </List>
        <div style={{ padding: "var(--nm-5)", borderTop: "1px solid var(--nm-divider)" }}>
          <SignOutOthers others={sessions.filter((s) => s.id !== current).length} />
        </div>
      </Card>
    </>
  );
}
