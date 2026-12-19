import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import LoginCard from "@/components/LoginCard";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { mode } = await searchParams;
  return (
    <main className="stage">
      <LoginCard mode={mode === "register" ? "register" : "login"} />
    </main>
  );
}
