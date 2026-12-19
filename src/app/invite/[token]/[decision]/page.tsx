import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function InvitationResponsePage({
  params,
}: {
  params: Promise<{ token: string; decision: string }>;
}) {
  const { token, decision } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || (decision !== "accept" && decision !== "reject")) notFound();

  const accepted = decision === "accept";
  return (
    <main className="stage top">
      <section className="panel narrow">
        <h1 className="h">Respond to invitation</h1>
        <p className="muted">
          {accepted ? "Confirm that you accept this booking invitation." : "Confirm that you reject this booking invitation."}
        </p>
        <form action={`/api/invitations/${token}/${decision}`} method="post">
          <button className={`btn${accepted ? "" : " danger"}`} type="submit">
            {accepted ? "Accept invitation" : "Reject invitation"}
          </button>
        </form>
      </section>
    </main>
  );
}