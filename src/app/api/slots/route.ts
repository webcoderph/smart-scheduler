import { NextResponse } from "next/server";
import { CONFIG } from "@/lib/config";
import { generateSlots } from "@/lib/availability";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const all = generateSlots();
    let taken = new Set<string>();

    if (all.length > 0) {
      const from = all[0].toISOString();
      const to = all[all.length - 1].toISOString();
      const rows = await getSql()`
        SELECT slot_start FROM bookings
        WHERE status IN ('confirmed', 'pending', 'accepted') AND slot_start >= ${from} AND slot_start <= ${to}`;
      taken = new Set(rows.map((r) => new Date(r.slot_start as string | Date).toISOString()));
    }

    return NextResponse.json(
      {
        meta: {
          hostName: CONFIG.hostName,
          eventTitle: CONFIG.eventTitle,
          slotMinutes: CONFIG.slotMinutes,
          hostTimezone: CONFIG.timezone,
        },
        slots: all.map((s) => {
          const start = s.toISOString();
          return { start, available: !taken.has(start) };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("GET /api/slots", err);
    return NextResponse.json({ error: "Could not load availability." }, { status: 500 });
  }
}
