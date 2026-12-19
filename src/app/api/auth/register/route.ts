import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSql } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { EMAIL_RE } from "@/lib/validate";

export const dynamic = "force-dynamic";
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? "").trim();
  const email = String(b?.email ?? "").trim().toLowerCase();
  const password = String(b?.password ?? "");

  if (!name || name.length > 100) return bad("Enter your name.");
  if (!EMAIL_RE.test(email) || email.length > 254) return bad("Enter a valid email address.");
  if (password.length < 8) return bad("Use at least 8 characters for your password.");
  if (password.length > 72) return bad("Use 72 characters or fewer for your password.");

  try {
    const hash = await bcrypt.hash(password, 10);
    const rows = await getSql()`
      INSERT INTO users (name, email, password_hash)
      VALUES (${name}, ${email}, ${hash})
      ON CONFLICT (email) DO NOTHING
      RETURNING id`;
    if (rows.length === 0) return bad("An account with that email already exists. Sign in instead.", 409);
    await createSession(rows[0].id as string);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("register", err);
    return bad("We couldn't create your account. Try again.", 500);
  }
}
