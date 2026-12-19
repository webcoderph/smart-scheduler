import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getAdmin } from "@/lib/auth";
import { UUID_RE } from "@/lib/validate";

export const dynamic = "force-dynamic";
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

type Ctx = { params: Promise<{ id: string }> };

/** Change a user's role or enabled state. */
export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await getAdmin();
  if (!admin) return bad("Forbidden", 403);
  const { id } = await params;
  if (!UUID_RE.test(id)) return bad("User not found.", 404);
  if (id === admin.id) return bad("You can't change your own role or status.");

  const b = await req.json().catch(() => null);
  const role = b?.role === "admin" || b?.role === "user" ? (b.role as string) : null;
  const disabled = typeof b?.disabled === "boolean" ? (b.disabled as boolean) : null;
  if (role === null && disabled === null) return bad("Nothing to update.");

  const rows = await getSql()`
    UPDATE users SET role = COALESCE(${role}, role), disabled = COALESCE(${disabled}, disabled)
    WHERE id = ${id} RETURNING id`;
  if (rows.length === 0) return bad("User not found.", 404);
  return NextResponse.json({ ok: true });
}

/** Delete a user. Their upcoming bookings are cancelled so the slots open up again. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const admin = await getAdmin();
  if (!admin) return bad("Forbidden", 403);
  const { id } = await params;
  if (!UUID_RE.test(id)) return bad("User not found.", 404);
  if (id === admin.id) return bad("You can't delete your own account.");

  const sql = getSql();
  await sql`
    UPDATE bookings SET status = 'cancelled', cancelled_at = now(), invite_token_hash = NULL
    WHERE user_id = ${id} AND status IN ('confirmed', 'pending', 'accepted') AND slot_start > now()`;
  const rows = await sql`DELETE FROM users WHERE id = ${id} RETURNING id`;
  if (rows.length === 0) return bad("User not found.", 404);
  return NextResponse.json({ ok: true });
}
