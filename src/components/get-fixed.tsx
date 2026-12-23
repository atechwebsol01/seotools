"use client";

import { Check, MessageCircle, Send } from "lucide-react";
import { useState } from "react";
import { allFindings, type Report } from "@/lib/report";
import { WHATSAPP_NUMBER } from "@/lib/links";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY;

/** The problems worth a conversation, worst first. */
function problems(report: Report) {
  return allFindings(report.sections)
    .filter((f) => f.status === "fail" || f.status === "warn")
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "fail" ? -1 : 1));
}

function summary(report: Report, title: string, link: string, limit: number) {
  const list = problems(report);
  const lines = [
    `${title}: ${report.target}`,
    report.score !== undefined ? `Score: ${report.score}/100` : "",
    `${list.filter((f) => f.status === "fail").length} to fix, ${list.filter((f) => f.status === "warn").length} to improve`,
    "",
    ...list.slice(0, limit).map((f) => `- ${f.status === "fail" ? "Fix" : "Improve"}: ${f.title}`),
    list.length > limit ? `- and ${list.length - limit} more` : "",
    "",
    `Report: ${link}`,
  ];
  return lines.filter((l, i) => l || lines[i - 1]).join("\n").trim();
}

type State = "idle" | "busy" | "done" | "error";

/**
 * The way from a report to ATECH: send the findings in one tap, by form or WhatsApp.
 * The form writes to the studio's leads table; the owner gets an email with the summary.
 */
export function GetFixed({ report, title }: { report: Report; title: string }) {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [trap, setTrap] = useState("");
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState("");
  const count = problems(report).length;
  const link = typeof window === "undefined" ? "" : window.location.href;
  const whatsapp = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Hello ATECH, please help me fix these.\n\n${summary(report, title, link, 6)}`,
  )}`;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "busy" || state === "done") return;
    if (trap) {
      setState("done");
      return;
    }
    const c = contact.trim();
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(c) && !/^\+?[0-9][0-9 ()-]{6,}$/.test(c)) {
      setError("Enter an email address or a phone number we can reach you on.");
      setState("error");
      return;
    }
    setState("busy");
    setError("");
    try {
      const res = await fetch(`${SB_URL}/rest/v1/atech_leads`, {
        method: "POST",
        headers: { apikey: SB_KEY!, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({
          name: name.trim().slice(0, 120) || null,
          contact: c.slice(0, 160),
          description: `${note.trim() ? `${note.trim().slice(0, 1000)}\n\n` : ""}${summary(report, title, link, 25)}`.slice(0, 4000),
          source: "seo-tools",
          meta: { tool: report.tool, target: report.target, score: report.score ?? null, problems: count, link },
        }),
      });
      if (!res.ok) throw new Error(res.status === 400 || res.status === 500 ? "limit" : "failed");
      setState("done");
    } catch (err) {
      setError(
        (err as Error).message === "limit"
          ? "We've had several messages from your connection in the last hour. Send it on WhatsApp instead."
          : "That didn't go through. Send it on WhatsApp instead, or try again.",
      );
      setState("error");
    }
  };

  return (
    <aside className="get-fixed no-print" aria-labelledby="get-fixed-title">
      <div>
        <h2 id="get-fixed-title">{count ? `Get ${count === 1 ? "this" : `these ${count}`} fixed` : "Keep it this way"}</h2>
        <p>
          {count
            ? "Send this report to ATECH Web Solutions. We reply within one working day with what it takes and a fixed price. SEO and speed fixes start at ₦150,000 (£400)."
            : "Nothing to fix here. If you're planning a new site or a redesign, ATECH Web Solutions builds sites that pass these checks from day one."}
        </p>
        <a className="btn btn-ghost btn-sm" href={whatsapp} target="_blank" rel="noopener">
          <MessageCircle size={15} aria-hidden="true" /> Send it on WhatsApp
        </a>
      </div>
      {SB_URL && SB_KEY && (
        <form onSubmit={send} noValidate>
          <div className="gf-row">
            <div>
              <label className="lbl" htmlFor="gf-name">
                Your name
              </label>
              <input id="gf-name" className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="lbl" htmlFor="gf-contact">
                Email or WhatsApp number
              </label>
              <input
                id="gf-contact"
                className="field"
                autoComplete="email"
                inputMode="email"
                required
                aria-invalid={state === "error" && !!error && !contact.trim()}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
              />
            </div>
          </div>
          <label className="lbl" htmlFor="gf-note">
            Anything we should know (optional)
          </label>
          <textarea id="gf-note" className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} style={{ minHeight: "4.5rem" }} />
          <input className="gf-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} name="website" />
          <button className={`btn btn-primary progress-btn ${state}`} type="submit" disabled={state === "busy" || state === "done"} aria-busy={state === "busy"}>
            {state === "done" ? (
              <>
                <Check size={16} aria-hidden="true" /> Sent. We&apos;ll be in touch.
              </>
            ) : state === "busy" ? (
              "Sending…"
            ) : (
              <>
                <Send size={15} aria-hidden="true" /> Send report to ATECH
              </>
            )}
          </button>
          <p className="hint" aria-live="polite" style={{ marginBottom: 0 }}>
            {error || "We use your details only to reply about this report."}
          </p>
        </form>
      )}
    </aside>
  );
}
