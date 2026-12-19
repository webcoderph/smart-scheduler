import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { sendInviteResponseEmail } from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ token: string; decision: string }> };

function redirect(req: Request, result: string) {
  const url = new URL("/invite/response", req.url);
  url.searchParams.set("result", result);
  return NextResponse.redirect(url, 303);
}

export async function POST(req: Request, { params }: Context) {
  const { token, decision } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || (decision !== "accept" && decision !== "reject")) {
    return redirect(req, "unavailable");
  }

  const status = decision === "accept" ? "accepted" : "rejected";
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const rows = await getSql()`
    UPDATE bookings
    SET status = ${status}, invite_token_hash = NULL
    WHERE invite_token_hash = ${tokenHash} AND status = 'pending'
    RETURNING guest_name, guest_email, invite_email, slot_start, guest_timezone`;
  const booking = rows[0];
  if (!booking?.invite_email) return redirect(req, "unavailable");

  try {
    await sendInviteResponseEmail({
      ownerName: booking.guest_name as string,
      ownerEmail: booking.guest_email as string,
      inviteEmail: booking.invite_email as string,
      start: new Date(booking.slot_start as string | Date),
      guestTimezone: booking.guest_timezone as string,
      decision: status,
    });
    return redirect(req, status);
  } catch (err) {
    console.error("Invite response notification failed", err);
    return redirect(req, `${status}-notification-failed`);
  }
}