"use client";

import { useCallback, useEffect, useState } from "react";

type U = { id: string; name: string; email: string; role: "user" | "admin"; disabled: boolean; created_at: string; upcoming: number };
type B = {
  id: string;
  slot_start: string;
  status: "confirmed" | "pending" | "accepted" | "rejected" | "cancelled";
  guest_name: string;
  guest_email: string;
  invite_email: string | null;
  account_email: string | null;
};

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );

export default function AdminPanel({ selfId }: { selfId: string }) {
  const [tab, setTab] = useState<"users" | "bookings">("users");
  const [users, setUsers] = useState<U[] | null>(null);
  const [bookings, setBookings] = useState<B[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [u, b] = await Promise.all([fetch("/api/admin/users", { cache: "no-store" }), fetch("/api/admin/bookings", { cache: "no-store" })]);
    if (!u.ok || !b.ok) return setError("We couldn't load admin data. Refresh to try again.");
    setUsers((await u.json()).users);
    setBookings((await b.json()).bookings);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function act(url: string, init: RequestInit) {
    setError(null);
    const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "That didn't work. Try again.");
    await load();
  }
  const patch = (id: string, body: object) => act(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(body) });

  return (
    <div className="panel">
      <h1 className="h">Admin</h1>
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={tab === "users"} onClick={() => setTab("users")}>
          Users{users ? ` (${users.length})` : ""}
        </button>
        <button role="tab" aria-selected={tab === "bookings"} onClick={() => setTab("bookings")}>
          Bookings
        </button>
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      {tab === "users" ? (
        users === null ? (
          <p className="muted">Loading…</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Upcoming</th>
                  <th>Joined</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const me = u.id === selfId;
                  return (
                    <tr key={u.id} className={u.disabled ? "off" : ""}>
                      <td>{u.name}{me && <span className="tag">You</span>}</td>
                      <td>{u.email}</td>
                      <td>{u.role === "admin" ? "Admin" : "User"}</td>
                      <td>{u.disabled ? "Disabled" : "Active"}</td>
                      <td className="num">{u.upcoming}</td>
                      <td>{fmt(u.created_at)}</td>
                      <td className="acts">
                        {!me && (
                          <>
                            <button className="link" onClick={() => patch(u.id, { role: u.role === "admin" ? "user" : "admin" })}>
                              {u.role === "admin" ? "Remove admin" : "Make admin"}
                            </button>
                            <button className="link" onClick={() => patch(u.id, { disabled: !u.disabled })}>
                              {u.disabled ? "Enable" : "Disable"}
                            </button>
                            <button
                              className="link warn"
                              onClick={() =>
                                window.confirm(`Delete ${u.name}? Their upcoming bookings will be cancelled.`) &&
                                act(`/api/admin/users/${u.id}`, { method: "DELETE" })
                              }
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : bookings === null ? (
        <p className="muted">Loading…</p>
      ) : bookings.length === 0 ? (
        <p className="muted">No bookings yet.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Guest</th>
                <th>Account</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => {
                const live = ["confirmed", "pending", "accepted"].includes(b.status) && new Date(b.slot_start).getTime() > Date.now();
                const statusLabel =
                  b.status === "pending" ? "Awaiting response" :
                  b.status === "accepted" ? "Accepted" :
                  b.status === "rejected" ? "Invite declined" :
                  b.status === "cancelled" ? "Cancelled" :
                  live ? "Upcoming" : "Completed";
                return (
                  <tr key={b.id} className={b.status === "cancelled" || b.status === "rejected" ? "off" : ""}>
                    <td>{fmt(b.slot_start)}</td>
                    <td>
                      {b.guest_name}
                      <br />
                      <span className="muted">{b.guest_email}</span>
                      {b.invite_email && <><br /><span className="muted">Invite: {b.invite_email}</span></>}
                    </td>
                    <td>{b.account_email ?? "Deleted user"}</td>
                    <td>{statusLabel}</td>
                    <td className="acts">
                      {live && (
                        <button
                          className="link warn"
                          onClick={() =>
                            window.confirm(`Cancel the booking for ${b.guest_name}? They'll be notified by email.`) &&
                            act(`/api/bookings/${b.id}`, { method: "DELETE" })
                          }
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
