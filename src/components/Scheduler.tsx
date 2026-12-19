"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { SessionUser } from "@/lib/auth";
import AuthForm from "./AuthForm";

type Slot = { start: string; available: boolean };
type Meta = { hostName: string; eventTitle: string; slotMinutes: number; hostTimezone: string };
type Booking = {
  id: string;
  start: string;
  end: string;
  inviteEmail: string | null;
  status: "pending" | "confirmed";
  emailSent: boolean;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const dayKey = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
const timeLabel = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const dayLabel = (key: string, style: "long" | "short" = "long") =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: style,
    month: style,
    day: "numeric",
  }).format(new Date(`${key}T12:00:00Z`));
const monthLabel = (y: number, m: number) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(y, m, 1)),
  );

function monthCells(y: number, m: number) {
  const lead = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) {
    cells.push(`${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return cells;
}

export default function Scheduler({ user }: { user: SessionUser | null }) {
  const router = useRouter();
  const [tz, setTz] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [month, setMonth] = useState<{ y: number; m: number } | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [step, setStep] = useState<"pick" | "details" | "done">("pick");
  const [notice, setNotice] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  const load = useCallback(async (zone: string, initial = false) => {
    try {
      const res = await fetch("/api/slots", { cache: "no-store" });
      if (!res.ok) throw new Error("load failed");
      const data: { meta: Meta; slots: Slot[] } = await res.json();
      setMeta(data.meta);
      setSlots(data.slots);
      setLoadError(null);
      if (initial) {
        const first = data.slots.find((s) => s.available) ?? data.slots[0];
        const key = first ? dayKey(first.start, zone) : dayKey(new Date().toISOString(), zone);
        const [y, m] = key.split("-").map(Number);
        setMonth({ y, m: m - 1 });
        if (first?.available) setDay(key);
      }
    } catch {
      setLoadError("We couldn't load available times. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    setTz(zone);
    load(zone, true);
  }, [load]);

  const byDay = useMemo(() => {
    const map: Record<string, Slot[]> = {};
    if (!tz) return map;
    for (const s of slots) (map[dayKey(s.start, tz)] ??= []).push(s);
    return map;
  }, [slots, tz]);

  const keys = Object.keys(byDay).sort();
  const idx = (k: string) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)) - 1;
  const canPrev = !!month && keys.length > 0 && month.y * 12 + month.m > idx(keys[0]);
  const canNext = !!month && keys.length > 0 && month.y * 12 + month.m < idx(keys[keys.length - 1]);
  const shiftMonth = (delta: number) =>
    setMonth((cur) => {
      if (!cur) return cur;
      const n = cur.y * 12 + cur.m + delta;
      return { y: Math.floor(n / 12), m: n % 12 };
    });

  const whenLong = (iso: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz ?? "UTC",
      weekday: "long",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!picked || !tz) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteEmail, start: picked, timezone: tz, website: trap }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (res.status === 409) {
        await load(tz);
        setNotice("Someone just took that time. Pick another one.");
        setPicked(null);
        setStep("pick");
        return;
      }
      if (!res.ok) {
        setFormError(data.error ?? "Something went wrong. Try again.");
        return;
      }
      setBooking(data);
      await load(tz);
      setStep("done");
    } catch {
      setFormError("Network problem. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function bookAnother() {
    setBooking(null);
    setPicked(null);
    setInviteEmail("");
    setNotice(null);
    setStep("pick");
  }

  const dayName = meta?.hostName ?? "";
  const daySlots = day ? (byDay[day] ?? []) : [];

  return (
    <section className="card" aria-busy={loading}>
      <aside className="aside">
        <p className="host">{dayName}</p>
        <h1 className="title">{meta?.eventTitle ?? "Book a time"}</h1>
        <ul className="facts">
          {meta && <li>{meta.slotMinutes} minutes</li>}
          {tz && <li>Times shown in {tz.replace(/_/g, " ")}</li>}
        </ul>
        {step === "details" && picked && (
          <div className="summary">
            <p>{whenLong(picked)}</p>
            <button type="button" className="link" onClick={() => setStep("pick")}>
              Change time
            </button>
          </div>
        )}
      </aside>

      {loadError ? (
        <div className="main single">
          <div className="empty" role="alert">
            <p>{loadError}</p>
            <button className="btn" onClick={() => tz && (setLoading(true), load(tz, true))}>
              Try again
            </button>
          </div>
        </div>
      ) : loading || !tz || !month ? (
        <div className="main single">
          <p className="muted">Loading times…</p>
        </div>
      ) : step === "pick" ? (
        <div className="main">
          <div className="cal">
            <div className="cal-head">
              <h2>{monthLabel(month.y, month.m)}</h2>
              <div className="nav">
                <button className="icon" aria-label="Previous month" disabled={!canPrev} onClick={() => shiftMonth(-1)}>
                  ‹
                </button>
                <button className="icon" aria-label="Next month" disabled={!canNext} onClick={() => shiftMonth(1)}>
                  ›
                </button>
              </div>
            </div>
            <div className="dow" aria-hidden="true">
              {WEEKDAYS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
            <div className="grid">
              {monthCells(month.y, month.m).map((k, i) => {
                if (!k) return <span key={`e${i}`} />;
                const list = byDay[k];
                const open = list?.some((s) => s.available);
                const full = !!list && !open;
                const cls = ["day", open && "has", full && "full", k === day && "sel"].filter(Boolean).join(" ");
                return (
                  <button
                    key={k}
                    className={cls}
                    disabled={!open}
                    aria-pressed={k === day}
                    aria-label={`${dayLabel(k)}${open ? "" : full ? ", fully booked" : ", unavailable"}`}
                    onClick={() => {
                      setDay(k);
                      setNotice(null);
                    }}
                  >
                    {Number(k.slice(8))}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="times">
            {notice && (
              <p className="notice" role="alert">
                {notice}
              </p>
            )}
            {day ? (
              <>
                <h3>{dayLabel(day)}</h3>
                <ul className="ledger">
                  {daySlots.map((s) => (
                    <li key={s.start}>
                      <button
                        className="slot"
                        disabled={!s.available}
                        onClick={() => {
                          setPicked(s.start);
                          setFormError(null);
                          setStep("details");
                        }}
                      >
                        <span className="t">{timeLabel(s.start, tz)}</span>
                        <span className="state">{s.available ? "Open" : "Taken"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="muted">
                {keys.length === 0 ? "No times are open right now. Check back soon." : "Pick a day to see open times."}
              </p>
            )}
          </div>
        </div>
      ) : step === "details" && picked && !user ? (
        <div className="main single form">
          <h2>Sign in to book</h2>
          <p className="muted">An account lets you see and cancel this booking later.</p>
          <AuthForm onDone={() => router.refresh()} />
          <div className="actions">
            <button type="button" className="btn ghost" onClick={() => setStep("pick")}>
              Back
            </button>
          </div>
        </div>
      ) : step === "details" && picked ? (
        <form className="main single form" onSubmit={submit} noValidate>
          <h2>Booking details</h2>
          <label>
            Invite email (optional)
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              autoComplete="email"
              maxLength={254}
              placeholder="someone@example.com"
            />
          </label>
          <input className="hp" tabIndex={-1} aria-hidden="true" autoComplete="off" name="website" value={trap} onChange={(e) => setTrap(e.target.value)} />
          {formError && (
            <p className="notice" role="alert">
              {formError}
            </p>
          )}
          <div className="actions">
            <button type="submit" className="btn" disabled={submitting}>
              {submitting ? "Booking…" : "Confirm booking"}
            </button>
            <button type="button" className="btn ghost" onClick={() => setStep("pick")}>
              Back
            </button>
          </div>
        </form>
      ) : (
        booking && (
          <div className="main single done">
            <svg className="check" viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
              <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h2>You&apos;re booked, {user?.name.split(" ")[0]}.</h2>
            <p className="when">{whenLong(booking.start)}</p>
            <p className="muted">
              {booking.emailSent
                ? booking.inviteEmail
                  ? `A confirmation was sent to ${user?.email}. An invitation was sent to ${booking.inviteEmail} and is awaiting a response.`
                  : `A confirmation with a calendar file is on its way to ${user?.email}.`
                : "Your booking is saved, but the confirmation email didn't send. Keep this page for your records."}
            </p>
            <Link className="link" href="/bookings">
              View or cancel my bookings
            </Link>
            <button className="btn ghost" onClick={bookAnother}>
              Book another time
            </button>
          </div>
        )
      )}
    </section>
  );
}
