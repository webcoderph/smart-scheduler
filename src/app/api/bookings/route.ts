import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { CONFIG } from "@/lib/config";
import { generateSlots } from "@/lib/availability";
import { getSql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { sendBookingEmails } from "@/lib/mailer";
import { EMAIL_RE } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

function validTimezone(tz: unknown): tz is string {
  if (typeof tz !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The signed-in user's own bookings. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return bad("Sign in to see your bookings.", 401);
  const rows = await getSql()`
    SELECT id, slot_start, slot_end, status, guest_name
    FROM bookings WHERE user_id = ${user.id}
    ORDER BY slot_start DESC LIMIT 200`;
  return NextResponse.json({ bookings: rows });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return bad("Sign in to book a time.", 401);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("Invalid request.");

  const inviteEmail = String(body.inviteEmail ?? "").trim().toLowerCase();
  const startRaw = new Date(String(body.start ?? ""));
  const timezone = validTimezone(body.timezone) ? body.timezone : CONFIG.timezone;

  if (body.website) return bad("Invalid request."); // honeypot
  if (inviteEmail && (!EMAIL_RE.test(inviteEmail) || inviteEmail.length > 254)) {
    return bad("Enter a valid invite email address.");
  }
  if (Number.isNaN(startRaw.getTime())) return bad("Choose a time.");

  const startIso = startRaw.toISOString();
  if (!generateSlots().some((s) => s.toISOString() === startIso)) {
    return bad("That time isn't available. Pick another one.");
  }

  const start = new Date(startIso);
  const end = new Date(start.getTime() + CONFIG.slotMinutes * 60_000);
  const inviteToken = inviteEmail ? randomBytes(32).toString("base64url") : null;
  const inviteTokenHash = inviteToken ? createHash("sha256").update(inviteToken).digest("hex") : null;
  const status = inviteEmail ? "pending" : "confirmed";

  try {
    // The partial unique index makes confirmed, accepted, and pending reservations atomic.
    const rows = await getSql()`
      INSERT INTO bookings (slot_start, slot_end, guest_name, guest_email, guest_timezone, user_id, invite_email, invite_token_hash, status)
      VALUES (${startIso}, ${end.toISOString()}, ${user.name}, ${user.email}, ${timezone}, ${user.id}, ${inviteEmail || null}, ${inviteTokenHash}, ${status})
      ON CONFLICT (slot_start) WHERE status IN ('confirmed', 'pending', 'accepted') DO NOTHING
      RETURNING id`;

    if (rows.length === 0) return bad("Someone just took that time.", 409);
    const id = rows[0].id as string;

    let emailSent = true;
    try {
      await sendBookingEmails({
        id,
        name: user.name,
        email: user.email,
        inviteEmail: inviteEmail || null,
        inviteToken,
        baseUrl: process.env.APP_URL || new URL(req.url).origin,
        start,
        end,
        guestTimezone: timezone,
      });
    } catch (err) {
      emailSent = false;
      console.error("Email failed", err);
    }

    return NextResponse.json({ id, start: startIso, end: end.toISOString(), inviteEmail: inviteEmail || null, status, emailSent }, { status: 201 });
  } catch (err) {
    console.error("POST /api/bookings", err);
    return bad("We couldn't save your booking. Try again.", 500);
  }
}
