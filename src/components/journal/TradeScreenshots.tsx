"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import Notice from "@/components/ui/Notice";
import { SCREENSHOT_BYTES, SCREENSHOT_LIMIT, SCREENSHOT_TYPES } from "@/lib/journal/annotations";
import type { Attachment } from "@/server/journal/attachments";
import s from "./journal.module.css";

const ATTACHMENTS = "/api/journal/attachments";

async function checkResponse(response: Response) {
  if (response.ok) return;
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  throw new Error(body?.error || "The screenshot request failed. Try again.");
}

export default function TradeScreenshots({ tradeId, files }: { tradeId: string; files: Attachment[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<Attachment | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const full = files.length >= SCREENSHOT_LIMIT;

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("screenshot");
    if (!(file instanceof File) || !file.size) {
      setError("Choose a screenshot to upload.");
      return;
    }
    if (file.size > SCREENSHOT_BYTES) {
      setError("Screenshots can be at most 5 MB.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await checkResponse(
        await fetch(`${ATTACHMENTS}?tradeId=${tradeId}`, {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) },
          body: file,
        }),
      );
      form.reset();
      setMessage("Screenshot added.");
      router.refresh();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteScreenshot(file: Attachment) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await checkResponse(await fetch(`${ATTACHMENTS}/${file.id}`, { method: "DELETE" }));
      setMessage("Screenshot removed.");
      router.refresh();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
      setRemove(null);
    }
  }

  return (
    <div className={s.formGrid}>
      {files.length > 0 && (
        <ul className={s.screenshots}>
          {files.map((file) => {
            const url = `${ATTACHMENTS}/${file.id}`;
            return (
              <li key={file.id}>
                <a className={s.screenshotLink} href={url} target="_blank" rel="noreferrer">
                  <Image className={s.screenshotImage} src={url} alt="" width={320} height={180} unoptimized />
                  <span>{file.name}</span>
                </a>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setRemove(file)}
                  aria-label={`Remove ${file.name}`}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {full ? (
        <p className={s.screenshotHint}>This trade has all six screenshot slots filled.</p>
      ) : (
        <form className={s.screenshotUpload} onSubmit={upload}>
          <Field label="Screenshot" hint="PNG, JPEG or WebP. Up to 5 MB each, six per trade.">
            <Input
              className={s.screenshotFile}
              name="screenshot"
              type="file"
              accept={SCREENSHOT_TYPES.join(",")}
              disabled={busy}
              required
            />
          </Field>
          <Button type="submit" variant="secondary" busy={busy}>
            Upload
          </Button>
        </form>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      {message && !error && <Notice tone="good">{message}</Notice>}
      {remove && (
        <Dialog
          open
          title="Remove screenshot"
          description={remove.name}
          onClose={() => setRemove(null)}
          actions={
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setRemove(null)}>
                Cancel
              </Button>
              <Button variant="danger" busy={busy} onClick={() => void deleteScreenshot(remove)}>
                Remove screenshot
              </Button>
            </>
          }
        >
          <p>This removes the screenshot from the trade.</p>
        </Dialog>
      )}
    </div>
  );
}
