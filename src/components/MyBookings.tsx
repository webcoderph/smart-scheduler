"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Row = { id: string; slot_start: string; status: "confirmed" | "pending" | "accepted" | "rejected" | "cancelled" };

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));

export default function MyBookings() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/bookings", { cache: "no-store" });
    if (!res.ok) return setError("We couldn't load your bookings. Refresh to try again.");
    setRows((await res.json()).bookings);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function cancel(id: string) {
    setBusy(id);
    setError(null);
    const res = await fetch(`/api/bookings/${id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    setConfirming(null);
    if (!res.ok) setError(data.error ?? "We couldn't cancel that booking. Try again.");
    await load();
  }

  const now = Date.now();
  const upcoming = rows?.filter((r) => ["confirmed", "pending", "accepted"].includes(r.status) && new Date(r.slot_start).getTime() > now).reverse() ?? [];
  const history = rows?.filter((r) => !upcoming.includes(r)) ?? [];

  return (
    <div className="panel">
      <h1 className="h">My bookings</h1>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {rows === null ? (
        <p className="muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="muted">
          You haven&apos;t booked anything yet. <Link className="link" href="/">Book a time</Link>
        </p>
      ) : (
        <>
          <h2 className="sub">Upcoming</h2>
          {upcoming.length === 0 ? (
            <p className="muted">
              Nothing coming up. <Link className="link" href="/">Book a time</Link>
            </p>
          ) : (
            <ul className="rows">
              {upcoming.map((r) => (
                <li key={r.id}>
                  <span className="when">{fmt(r.slot_start)}</span>
                  {r.status === "pending" && <span className="tag">Awaiting response</span>}
                  {confirming === r.id ? (
                    <span className="inline">
                      <span>Cancel this booking?</span>
                      <button className="btn danger" disabled={busy === r.id} onClick={() => cancel(r.id)}>
                        {busy === r.id ? "Cancelling…" : "Yes, cancel it"}
                      </button>
                      <button className="btn ghost" onClick={() => setConfirming(null)}>
                        Keep it
                      </button>
                    </span>
                  ) : (
                    <button className="btn ghost" onClick={() => setConfirming(r.id)}>
                      Cancel booking
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {history.length > 0 && (
            <>
              <h2 className="sub">Past and cancelled</h2>
              <ul className="rows past">
                {history.map((r) => (
                  <li key={r.id}>
                    <span className={r.status === "cancelled" || r.status === "rejected" ? "when struck" : "when"}>{fmt(r.slot_start)}</span>
                    <span className="tag">
                      {r.status === "cancelled" ? "Cancelled" : r.status === "rejected" ? "Invite declined" : "Completed"}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
