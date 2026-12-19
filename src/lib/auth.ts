import { cache } from "react";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { getSql } from "./db";

export type SessionUser = { id: string; name: string; email: string; role: "user" | "admin" };

const COOKIE = "session";
const WEEK = 7 * 24 * 60 * 60;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set to 32+ characters");
  return new TextEncoder().encode(s);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: WEEK,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/** Looks the user up on every request, so disabling or deleting an account takes effect immediately. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  try {
    const token = (await cookies()).get(COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secret());
    const rows = await getSql()`
      SELECT id, name, email, role FROM users WHERE id = ${payload.sub as string} AND disabled = false`;
    return (rows[0] as SessionUser | undefined) ?? null;
  } catch {
    return null;
  }
});

export async function getAdmin() {
  const user = await getCurrentUser();
  return user?.role === "admin" ? user : null;
}
