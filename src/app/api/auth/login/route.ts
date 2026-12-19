import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSql } from "@/lib/db";
import { createSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const email = String(b?.email ?? "").trim().toLowerCase();
  const password = String(b?.password ?? "");
  if (!email || !password) return bad("Enter your email and password.");

  try {
    const rows = await getSql()`SELECT id, password_hash, disabled FROM users WHERE email = ${email}`;
    const u = rows[0] as { id: string; password_hash: string; disabled: boolean } | undefined;
    const ok = u ? await bcrypt.compare(password, u.password_hash) : false;
    if (!u || !ok) return bad("Incorrect email or password.", 401);
    if (u.disabled) return bad("This account is disabled. Contact the host.", 403);
    await createSession(u.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("login", err);
    return bad("We couldn't sign you in. Try again.", 500);
  }
}
