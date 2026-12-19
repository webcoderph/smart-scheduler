import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const rows = await getSql()`
    SELECT u.id, u.name, u.email, u.role, u.disabled, u.created_at,
      (SELECT count(*) FROM bookings b
        WHERE b.user_id = u.id AND b.status IN ('confirmed', 'pending', 'accepted') AND b.slot_start > now())::int AS upcoming
    FROM users u ORDER BY u.created_at DESC`;
  return NextResponse.json({ users: rows });
}
