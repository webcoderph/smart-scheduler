import nodemailer from "nodemailer";
import { CONFIG } from "./config";

type Details = {
  id: string;
  name: string;
  email: string;
  inviteEmail?: string | null;
  inviteToken?: string | null;
  baseUrl?: string;
  start: Date;
  end: Date;
  guestTimezone: string;
};

let transport: nodemailer.Transporter | null = null;
function getTransport() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) throw new Error("GMAIL_USER / GMAIL_APP_PASSWORD are not set");
  transport ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
  });
  return transport;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const when = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(d);

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function ics(d: Details, cancel = false) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Smart Scheduler//EN",
    cancel ? "METHOD:CANCEL" : "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${d.id}@smart-scheduler`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(d.start)}`,
    `DTEND:${stamp(d.end)}`,
    `SUMMARY:${CONFIG.eventTitle} with ${CONFIG.hostName}`,
    ...(cancel ? ["STATUS:CANCELLED", "SEQUENCE:1"] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

function shell(title: string, rows: [string, string][], footer: string) {
  const body = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 16px 6px 0;color:#6b7060">${k}</td><td style="padding:6px 0;font-weight:600">${v}</td></tr>`,
    )
    .join("");
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:28px;color:#1b1d18">
<h1 style="font-size:22px;margin:0 0 16px">${title}</h1>
<table style="border-collapse:collapse;font-size:15px">${body}</table>
<p style="margin:20px 0 0;color:#6b7060;font-size:13px">${footer}</p></div>`;
}

export async function sendBookingEmails(d: Details) {
  const t = getTransport();
  const user = process.env.GMAIL_USER!;
  const hostEmail = process.env.HOST_EMAIL || user;
  const from = `"${CONFIG.hostName} Scheduling" <${user}>`;
  const first = d.name.split(" ")[0];

  const guest = t.sendMail({
    from,
    to: d.email,
    replyTo: hostEmail,
    subject: d.inviteEmail
      ? `Invitation sent: ${CONFIG.eventTitle} with ${CONFIG.hostName}`
      : `Confirmed: ${CONFIG.eventTitle} with ${CONFIG.hostName}`,
    text: `You're booked, ${first}.\n\n${CONFIG.eventTitle} with ${CONFIG.hostName}\n${when(d.start, d.guestTimezone)}${d.inviteEmail ? `\n\nWaiting for ${d.inviteEmail} to accept the invitation.` : ""}\n\nA calendar file is attached. Reply to this email if you need to change the time.`,
    html: shell(
      `You're booked, ${esc(first)}.`,
      [
        ["What", esc(CONFIG.eventTitle)],
        ["When", esc(when(d.start, d.guestTimezone))],
      ],
      d.inviteEmail
        ? `Waiting for ${esc(d.inviteEmail)} to accept the invitation. A calendar file is attached.`
        : "A calendar file is attached. Reply to this email if you need to change the time.",
    ),
    attachments: [{ filename: "invite.ics", content: ics(d), contentType: "text/calendar" }],
  });

  const host = t.sendMail({
    from,
    to: hostEmail,
    replyTo: d.email,
    subject: `New booking: ${d.name}, ${when(d.start, CONFIG.timezone)}`,
    text: `${d.name} <${d.email}> booked ${CONFIG.eventTitle}.\n${when(d.start, CONFIG.timezone)}`,
    html: shell(
      "New booking",
      [
        ["Guest", esc(d.name)],
        ["Email", esc(d.email)],
        ["When", esc(when(d.start, CONFIG.timezone))],
        ["Guest time", esc(when(d.start, d.guestTimezone))],
      ],
      "Reply to this email to reach the guest.",
    ),
    attachments: [{ filename: "invite.ics", content: ics(d), contentType: "text/calendar" }],
  });

  const invite = d.inviteEmail && d.inviteToken && d.baseUrl
    ? (() => {
        const acceptUrl = new URL(`/invite/${d.inviteToken}/accept`, d.baseUrl).toString();
        const rejectUrl = new URL(`/invite/${d.inviteToken}/reject`, d.baseUrl).toString();
        const actions = `<br><br><a href="${esc(acceptUrl)}" style="display:inline-block;background:#315c42;color:#fff;padding:12px 20px;text-decoration:none;border-radius:6px;margin-right:8px">Accept</a> <a href="${esc(rejectUrl)}" style="display:inline-block;background:#8b352e;color:#fff;padding:12px 20px;text-decoration:none;border-radius:6px">Reject</a>`;
        return t.sendMail({
        from,
        to: d.inviteEmail,
        replyTo: d.email,
        subject: `You're invited: ${CONFIG.eventTitle} with ${CONFIG.hostName}`,
        text: `${d.name} invited you to ${CONFIG.eventTitle} with ${CONFIG.hostName}.\n${when(d.start, d.guestTimezone)}\n\nAccept: ${acceptUrl}\nReject: ${rejectUrl}\n\nA calendar file is attached.`,
        html: shell(
          "You're invited",
          [
            ["Invited by", esc(d.name)],
            ["What", esc(CONFIG.eventTitle)],
            ["When", esc(when(d.start, d.guestTimezone))],
          ],
          `Use one of these buttons to respond. A calendar file is attached.${actions}`,
        ),
        attachments: [{ filename: "invite.ics", content: ics(d), contentType: "text/calendar" }],
        });
      })()
    : Promise.resolve();

  await Promise.all([guest, host, invite]);
}

export async function sendInviteResponseEmail(d: {
  ownerName: string;
  ownerEmail: string;
  inviteEmail: string;
  start: Date;
  guestTimezone: string;
  decision: "accepted" | "rejected";
}) {
  const t = getTransport();
  const user = process.env.GMAIL_USER!;
  const accepted = d.decision === "accepted";
  const response = accepted ? "accepted" : "rejected";
  const whenText = when(d.start, d.guestTimezone);

  await t.sendMail({
    from: `"${CONFIG.hostName} Scheduling" <${user}>`,
    to: d.ownerEmail,
    replyTo: d.inviteEmail,
    subject: `Invitation ${response}: ${CONFIG.eventTitle}`,
    text: `${d.inviteEmail} ${response} your booking invitation.\n\n${CONFIG.eventTitle} with ${CONFIG.hostName}\n${whenText}`,
    html: shell(
      `Invitation ${response}`,
      [
        ["Invitee", esc(d.inviteEmail)],
        ["Your booking", esc(CONFIG.eventTitle)],
        ["When", esc(whenText)],
      ],
      `${esc(d.ownerName)}, ${d.inviteEmail} ${response} your invitation.`,
    ),
  });
}

export async function sendCancellationEmails(d: {
  id: string;
  name: string;
  email: string;
  start: Date;
  guestTimezone: string;
  byAdmin: boolean;
}) {
  const t = getTransport();
  const user = process.env.GMAIL_USER!;
  const hostEmail = process.env.HOST_EMAIL || user;
  const from = `"${CONFIG.hostName} Scheduling" <${user}>`;
  const end = new Date(d.start.getTime() + CONFIG.slotMinutes * 60_000);
  const details: Details = { id: d.id, name: d.name, email: d.email, start: d.start, end, guestTimezone: d.guestTimezone };
  const first = d.name.split(" ")[0];
  const cancel = [{ filename: "cancelled.ics", content: ics(details, true), contentType: "text/calendar; method=CANCEL" }];

  const guest = t.sendMail({
    from,
    to: d.email,
    replyTo: hostEmail,
    subject: `Cancelled: ${CONFIG.eventTitle} with ${CONFIG.hostName}`,
    text: `Hi ${first}, your booking for ${when(d.start, d.guestTimezone)} was cancelled${d.byAdmin ? " by the host" : ""}. You can book another time at any point.`,
    html: shell(
      `Your booking was cancelled`,
      [
        ["What", esc(CONFIG.eventTitle)],
        ["Was", esc(when(d.start, d.guestTimezone))],
      ],
      `${d.byAdmin ? "The host cancelled this booking. " : ""}You can book another time whenever you like.`,
    ),
    attachments: cancel,
  });

  const host = t.sendMail({
    from,
    to: hostEmail,
    replyTo: d.email,
    subject: `Cancelled: ${d.name}, ${when(d.start, CONFIG.timezone)}`,
    text: `${d.name} <${d.email}>: booking for ${when(d.start, CONFIG.timezone)} was cancelled${d.byAdmin ? " by an admin" : ""}. The slot is open again.`,
    html: shell(
      "Booking cancelled",
      [
        ["Guest", esc(d.name)],
        ["Email", esc(d.email)],
        ["Was", esc(when(d.start, CONFIG.timezone))],
      ],
      "The slot is open again.",
    ),
    attachments: cancel,
  });

  await Promise.all([guest, host]);
}
