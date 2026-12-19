import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import AdminPanel from "@/components/AdminPanel";

export default async function AdminPage() {
  const admin = await getAdmin();
  if (!admin) redirect("/");
  return (
    <main className="stage top">
      <AdminPanel selfId={admin.id} />
    </main>
  );
}
