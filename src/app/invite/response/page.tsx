import Link from "next/link";

export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  accepted: "You accepted the invitation. The booking owner has been notified.",
  rejected: "You rejected the invitation. The booking owner has been notified, and the time is available again.",
  "accepted-notification-failed": "Your acceptance was recorded, but we couldn't email the booking owner.",
  "rejected-notification-failed": "Your rejection was recorded and the time is available again, but we couldn't email the booking owner.",
  unavailable: "This invitation is invalid or has already been answered.",
};

export default async function InvitationResponseResult({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { result } = await searchParams;
  const message = (result && messages[result]) || messages.unavailable;

  return (
    <main className="stage top">
      <section className="panel narrow">
        <h1 className="h">Invitation response</h1>
        <p>{message}</p>
        <Link className="link" href="/">
          Return to scheduler
        </Link>
      </section>
    </main>
  );
}