import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { sendCancellationEmails } from "@/lib/mailer";
import { UUID_RE } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Cancel a booking. Allowed for its owner or an admin; frees the slot immediately. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return bad("Sign in to cancel a booking.", 401);

  const { id } = await params;
  if (!UUID_RE.test(id)) return bad("Booking not found.", 404);

  const sql = getSql();
  const found = await sql`
    SELECT id, user_id, slot_start, status, guest_name, guest_email, guest_timezone
    FROM bookings WHERE id = ${id}`;
  const b = found[0];
  if (!b || (b.user_id !== user.id && user.role !== "admin")) return bad("Booking not found.", 404);
  if (b.status === "cancelled") return bad("This booking is already cancelled.", 409);
  if (new Date(b.slot_start as string).getTime() <= Date.now()) {
    return bad("Past bookings can't be cancelled.");
  }

  const rows = await sql`
    UPDATE bookings SET status = 'cancelled', cancelled_at = now(), invite_token_hash = NULL
    WHERE id = ${id} AND status IN ('confirmed', 'pending', 'accepted')
    RETURNING id`;
  if (rows.length === 0) return bad("This booking is already cancelled.", 409);

  let emailSent = true;
  try {
    await sendCancellationEmails({
      id,
      name: b.guest_name as string,
      email: b.guest_email as string,
      start: new Date(b.slot_start as string),
      guestTimezone: b.guest_timezone as string,
      byAdmin: b.user_id !== user.id,
    });
  } catch (err) {
    emailSent = false;
    console.error("Cancel email failed", err);
  }
  return NextResponse.json({ ok: true, emailSent });
}
