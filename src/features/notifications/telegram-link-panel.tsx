"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmTelegramLinkAction, disconnectTelegramAction, queueTelegramTestNotificationAction, startTelegramLinkAction } from "@/features/notifications/review-communication-actions";

export type TelegramLinkStatus = {
  connected: boolean;
  linked_at: string | null;
  link_status: "not_started" | "pending" | "awaiting_confirmation" | "connected" | "expired" | "cancelled";
  expires_at: string | null;
};

export function TelegramLinkPanel({ status, linkingConfigured, testConfigured, returnPath }: {
  status: TelegramLinkStatus; linkingConfigured: boolean; testConfigured: boolean;
  returnPath: "/admin/settings/notifications" | "/organiser/settings/notifications";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [link, setLink] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function startLink() {
    startTransition(async () => {
      const result = await startTelegramLinkAction();
      if (!result.ok) {
        setNotice(result.error === "configuration_required" ? "Telegram linking is not configured yet." : "A Telegram link could not be created. Refresh the page and try again.");
        return;
      }
      setLink(result.url);
      setNotice("Open the bot and press Start. Return here and confirm before Zevunio enables Telegram notifications.");
    });
  }

  function confirmLink() {
    startTransition(async () => {
      const result = await confirmTelegramLinkAction();
      setLink(null);
      setNotice(result.ok ? "Telegram is connected. Select the notification types below and save." : "The link has expired or is unavailable. Start a new connection.");
    });
  }

  function disconnect() {
    startTransition(async () => {
      const result = await disconnectTelegramAction();
      setLink(null);
      setNotice(result.ok ? "Telegram was disconnected and queued messages were suppressed." : "Telegram could not be disconnected. Refresh and try again.");
    });
  }

  function queueTest() {
    startTransition(async () => {
      const result = await queueTelegramTestNotificationAction(returnPath);
      setNotice(result.ok ? "A private Telegram test notification was queued. Delivery status appears in the authorised history." : "The test notification could not be queued. Confirm that Telegram is connected and enabled.");
    });
  }

  return <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
    <p className="text-sm font-medium text-brand-ink">{status.connected ? `Connected${status.linked_at ? ` since ${new Date(status.linked_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST` : ""}` : status.link_status === "awaiting_confirmation" ? "Telegram is waiting for confirmation in this account." : status.link_status === "expired" ? "The previous connection link expired." : "Not connected"}</p>
    <p className="mt-1 text-sm leading-5 text-slate-600">Telegram linking is optional. Zevunio sends only private-chat messages after you confirm the connection here. Bots cannot start a chat without your action.</p>
    {!linkingConfigured && <p className="mt-2 text-xs text-slate-500">Configuration required. Telegram linking and delivery are disabled until the server webhook and provider are intentionally configured.</p>}
    {notice && <p className="mt-3 text-sm text-slate-700" role="status">{notice}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      {!status.connected && status.link_status !== "awaiting_confirmation" && <button className="min-h-10 rounded-lg border border-brand-primary px-3 text-sm font-semibold text-brand-primary-contrast disabled:opacity-60" disabled={pending || !linkingConfigured} onClick={startLink} type="button">{pending ? "Preparing link…" : "Connect Telegram"}</button>}
      {!status.connected && status.link_status === "awaiting_confirmation" && <button className="min-h-10 rounded-lg bg-brand-primary px-3 text-sm font-semibold text-white disabled:opacity-60" disabled={pending || !linkingConfigured} onClick={confirmLink} type="button">{pending ? "Confirming…" : "Confirm Telegram connection"}</button>}
      {!status.connected && status.link_status === "pending" && <button className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700" onClick={() => router.refresh()} type="button">Refresh link status</button>}
      {status.connected && <button className="min-h-10 rounded-lg border border-rose-300 px-3 text-sm font-semibold text-rose-800 disabled:opacity-60" disabled={pending} onClick={disconnect} type="button">{pending ? "Disconnecting…" : "Disconnect Telegram"}</button>}
      {status.connected && testConfigured && <button className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 disabled:opacity-60" disabled={pending} onClick={queueTest} type="button">Queue synthetic test notification</button>}
      {link && <a className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white" href={link} rel="noreferrer noopener" target="_blank">Open Telegram bot</a>}
    </div>
    {status.expires_at && status.link_status === "awaiting_confirmation" && <p className="mt-2 text-xs text-slate-500">This confirmation request expires {new Date(status.expires_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST.</p>}
  </div>;
}
