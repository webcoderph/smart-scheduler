"use client";

import { useRouter } from "next/navigation";
import AuthForm from "./AuthForm";

export default function LoginCard({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  return (
    <div className="panel narrow">
      <AuthForm
        initialMode={mode}
        onDone={() => {
          router.push("/");
          router.refresh();
        }}
      />
    </div>
  );
}
