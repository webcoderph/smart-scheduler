# Smart Scheduler

Calendly-style booking: see open times, pick a slot, enter name and email, get a confirmation email.
Booked slots show as **Taken** for everyone afterward.

Stack: Next.js 15 (App Router), Neon Postgres, Gmail SMTP (Nodemailer).

## Setup

1. `npm install`
2. Create a project at neon.tech and copy the **pooled** connection string.
3. In your Google Account turn on 2-Step Verification, then create an **App Password**.
4. `cp .env.example .env.local` and fill in `DATABASE_URL`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`,
   `AUTH_SECRET` (`openssl rand -base64 32`) and `ADMIN_EMAIL` / `ADMIN_PASSWORD` for the first admin.
5. `npm run db:migrate` (needs Node 20.6+). Safe to re-run; it upgrades an existing database in place.
6. `npm run dev` and open http://localhost:3000

Deploy: push to GitHub, import into Vercel, add the same env vars.

## How it works

- `src/lib/config.ts`: hours, slot length, days ahead, minimum notice, timezone.
- `src/lib/availability.ts`: generates slots in the host's timezone as UTC instants.
- `GET /api/slots`: every slot with `available: true/false` (booked ones are `false`).
- `POST /api/bookings`: validates the slot is one the host offers, then inserts with
  `UNIQUE(slot_start)` + `ON CONFLICT DO NOTHING`. Two people booking the same slot at once
  can't both win; the loser gets a 409 and is sent back to pick another time.
- Emails (guest confirmation + host notification, both with an `.ics` file) are sent after the
  booking is saved. If Gmail fails, the booking stays and the UI says so.
- Guests see times in their own timezone; the host's timezone is used for working hours.

## Accounts, admin and cancelling

- Anyone can browse times; booking needs an account (sign-in appears inline, so the chosen time isn't lost).
- Sessions are a signed, httpOnly cookie. The user is re-checked in the database on every request,
  so disabling or deleting someone locks them out immediately.
- `/bookings`: a user's own bookings, with cancel (inline confirm). Cancelling frees the slot at once and
  emails both sides, with a calendar cancellation attached.
- `/admin` (admin role only): list users, make or remove admin, disable or enable, delete (upcoming
  bookings are cancelled), and see or cancel any booking. Admins can't change or delete themselves.
- Slot uniqueness is a partial unique index on confirmed bookings only, which is why a cancelled slot can be booked again.
