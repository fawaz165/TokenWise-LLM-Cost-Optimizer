"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Share2,
} from "lucide-react";
import type { CalculatorAssumptions } from "@/lib/engine/calculator-runner";
import type { PortfolioOptimizationResult } from "@/types/optimization";
import type { WorkloadList } from "@/types/workload";

interface SaveAndSharePanelProps {
  result: PortfolioOptimizationResult;
  workloads?: WorkloadList;
  assumptions?: CalculatorAssumptions;
}

export function SaveAndSharePanel({
  result,
  workloads,
  assumptions,
}: SaveAndSharePanelProps) {
  const [title, setTitle] = useState("LLM Cost Optimization Report");
  const [saving, setSaving] = useState(false);
  const [shareSlug, setShareSlug] = useState<string | null>(null);
  const [sharePath, setSharePath] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [email, setEmail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<"idle" | "sent" | "error">("idle");
  const [emailMessage, setEmailMessage] = useState<string | null>(null);

  async function handleSaveReport() {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    setCopied(false);

    try {
      if (!workloads || workloads.length === 0) {
        setSaveError("No validated workloads available to save.");
        setSaving(false);
        return;
      }
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || "LLM Cost Optimization Report",
          isPublic: true,
          workloads,
          ...(assumptions ? { assumptions } : {}),
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        shareSlug?: string;
        sharePath?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok || !body?.ok || !body.shareSlug || !body.sharePath) {
        setSaveError(
          body?.error?.message ??
            "Could not save report right now. Your results remain available on this page.",
        );
        return;
      }

      setShareSlug(body.shareSlug);
      setSharePath(body.sharePath);
      setEmailStatus("idle");
      setEmailMessage(null);
    } catch {
      setSaveError("Network error while saving report. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyLink() {
    if (!sharePath) return;
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${sharePath}`
        : sharePath;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      setCopied(false);
    }
  }

  async function handleSendEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shareSlug || sendingEmail) return;

    setSendingEmail(true);
    setEmailStatus("idle");
    setEmailMessage(null);

    try {
      const response = await fetch("/api/reports/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail: email.trim(), shareSlug }),
      });
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        messageId?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok || !body?.ok || !body.messageId) {
        setEmailStatus("error");
        setEmailMessage(
          body?.error?.message ??
            "Email delivery could not be confirmed. Use the shareable link above.",
        );
        return;
      }

      setEmailStatus("sent");
      setEmailMessage("Report sent successfully via Resend.");
      setEmail("");
    } catch {
      setEmailStatus("error");
      setEmailMessage(
        "Network error while sending email. Use the shareable link above.",
      );
    } finally {
      setSendingEmail(false);
    }
  }

  return (
    <section
      aria-labelledby="save-share-heading"
      className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            id="save-share-heading"
            className="flex items-center gap-2 text-base font-semibold text-slate-900"
          >
            <Share2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Save, share, or email this report
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Saves a public, read-only {result.workloads.length}-workload snapshot
            accessible to anyone with the generated URL (marked{" "}
            <code>noindex</code>, excludes raw prompts and IPs, and blocks or
            replaces email-address patterns).{" "}
            <strong className="font-semibold text-slate-800">
              Privacy notice:
            </strong>{" "}
            Automated checks cannot guarantee full PII removal from free-text
            report titles or workload names—avoid entering people&apos;s names,
            confidential clients, or sensitive business details before saving.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label
            htmlFor="share-report-title"
            className="block text-xs font-medium text-slate-800"
          >
            Report title
          </label>
          <input
            id="share-report-title"
            type="text"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700"
          />
        </div>

        <button
          type="button"
          onClick={handleSaveReport}
          disabled={saving || !workloads || workloads.length === 0}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : (
            <>
              <Share2 className="h-4 w-4" aria-hidden="true" />
              Save &amp; get share link
            </>
          )}
        </button>
      </div>

      {saveError && (
        <p
          role="alert"
          className="mt-3 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{saveError}</span>
        </p>
      )}

      {sharePath && shareSlug && (
        <div className="mt-4 space-y-4 rounded-xl border border-teal-200 bg-teal-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-900">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Public share link created
              </p>
              <p className="mt-1 wrap-anywhere font-mono text-xs text-slate-800">
                {sharePath}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-50"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy URL
                  </>
                )}
              </button>
              <Link
                href={sharePath}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Open report
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <form
            onSubmit={handleSendEmail}
            className="flex flex-col gap-2 border-t border-teal-200 pt-3 sm:flex-row sm:items-center"
          >
            <label htmlFor="share-report-email" className="sr-only">
              Recipient email
            </label>
            <input
              id="share-report-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Send report link to email (optional)"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            />
            <button
              type="submit"
              disabled={sendingEmail}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {sendingEmail ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Email report
            </button>
          </form>

          {emailMessage && (
            <p
              role={emailStatus === "error" ? "alert" : "status"}
              className={`text-xs font-medium ${
                emailStatus === "sent" ? "text-teal-900" : "text-amber-900"
              }`}
            >
              {emailMessage}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
