import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const rows = await getSql()`
    SELECT b.id, b.slot_start, b.status, b.guest_name, b.guest_email, b.invite_email, u.email AS account_email
    FROM bookings b LEFT JOIN users u ON u.id = b.user_id
    ORDER BY b.slot_start DESC LIMIT 200`;
  return NextResponse.json({ bookings: rows });
}
