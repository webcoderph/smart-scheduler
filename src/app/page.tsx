import Scheduler from "@/components/Scheduler";
import { getCurrentUser } from "@/lib/auth";

export default async function Page() {
  const user = await getCurrentUser();
  return (
    <main className="stage">
      <Scheduler user={user} />
    </main>
  );
}
