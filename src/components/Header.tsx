import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import LogoutButton from "./LogoutButton";

export default async function Header() {
  const user = await getCurrentUser();
  return (
    <header className="bar">
      <Link href="/" className="brand">
        Book a time
      </Link>
      <nav aria-label="Account">
        {user ? (
          <>
            <Link href="/bookings">My bookings</Link>
            {user.role === "admin" && <Link href="/admin">Admin</Link>}
            <span className="who">{user.name.split(" ")[0]}</span>
            <LogoutButton />
          </>
        ) : (
          <>
            <Link href="/login">Sign in</Link>
            <Link href="/login?mode=register">Create account</Link>
          </>
        )}
      </nav>
    </header>
  );
}
