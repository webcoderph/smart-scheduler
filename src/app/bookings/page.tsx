import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import MyBookings from "@/components/MyBookings";

export default async function BookingsPage() {
  if (!(await getCurrentUser())) redirect("/login");
  return (
    <main className="stage top">
      <MyBookings />
    </main>
  );
}
