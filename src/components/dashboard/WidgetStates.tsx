/** What a dashboard widget shows while it loads, and when its data couldn't be loaded. */
import Card from "@/components/ui/Card";
import { ErrorState, SkeletonLines } from "@/components/ui/States";
import RetryButton from "./RetryButton";

export function WidgetSkeleton({ title, lines = 4 }: { title: string; lines?: number }) {
  return (
    <Card title={title}>
      <SkeletonLines lines={lines} label={`Loading ${title.toLowerCase()}`} />
    </Card>
  );
}

export function WidgetError({ title, children }: { title: string; children?: string }) {
  return (
    <Card title={title}>
      <ErrorState action={<RetryButton />}>{children ?? "This couldn't be loaded just now."}</ErrorState>
    </Card>
  );
}
