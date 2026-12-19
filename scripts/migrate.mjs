import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL);

const statements = readFileSync(new URL("../schema.sql", import.meta.url), "utf8")
  .split(";")
  .map((s) => s.trim())
  .filter(Boolean);
for (const stmt of statements) await sql.query(stmt);
console.log("Tables are up to date.");

const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME = "Admin" } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  // Creates the admin, or promotes the account if it exists. Never overwrites an existing password.
  await sql`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (${ADMIN_NAME}, ${ADMIN_EMAIL.toLowerCase()}, ${hash}, 'admin')
    ON CONFLICT (email) DO UPDATE SET role = 'admin', disabled = false`;
  console.log(`Admin ready: ${ADMIN_EMAIL.toLowerCase()}`);
} else {
  console.log("Set ADMIN_EMAIL and ADMIN_PASSWORD in .env.local to create the first admin.");
}
