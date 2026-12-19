# Smart Scheduler

A sign-in based scheduling app. Users choose an available time, optionally invite another person to accept or reject it, and manage their bookings. It is built with Next.js 15 App Router, Neon Postgres, and Gmail SMTP via Nodemailer.

## Setup

1. Install Node.js 20.6 or newer and run `npm install`.
2. Create a Neon project and copy its **pooled** connection string.
3. Enable 2-Step Verification in the Gmail account used to send mail, then create a Gmail App Password.
4. Copy `.env.example` to `.env.local` and configure:
   - `DATABASE_URL`: Neon pooled connection string.
   - `GMAIL_USER` and `GMAIL_APP_PASSWORD`: Gmail SMTP credentials.
   - `HOST_EMAIL`: optional address for host notifications; defaults to `GMAIL_USER`.
   - `HOST_NAME`, `EVENT_TITLE`, `HOST_TIMEZONE`: optional scheduling profile settings.
   - `AUTH_SECRET`: random value of at least 32 characters; generate with `openssl rand -base64 32`.
   - `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`: optional first-admin account, created by migration. Use a strong password.
   - `APP_URL`: optional public site origin used in invitation links. Set this in production if the request origin is not the public app URL, for example `https://scheduler.example.com`.
5. Run `npm run db:migrate`. This creates or upgrades the database schema and creates/promotes the configured admin. It is safe to rerun.
6. Run `npm run dev` and open `http://localhost:3000`.

For deployment, configure the same environment variables in the hosting provider, set `APP_URL` to the public origin, and run the database migration against the production database.

## Booking lifecycle

1. The scheduler calls `GET /api/slots`. `src/lib/availability.ts` generates candidate slots using the host timezone, weekday and working-hour settings, `daysAhead`, and minimum notice in `src/lib/config.ts`. Stored times are UTC instants; the calendar displays them in the visitor's local timezone.
2. Anyone can browse slots. Booking requires an account. If a visitor is signed out, signing in or registering preserves the selected time. The booking form gets the user's name and email from their account; the only additional field is an optional invite email.
3. `POST /api/bookings` validates the requested slot against the current generated availability and attempts an atomic database insert. A database uniqueness constraint prevents two active bookings from taking the same time; a conflicting request receives HTTP 409.
4. Without an invite email, the booking starts as `confirmed`. With an invite email, it starts as `pending`, and that slot remains unavailable while awaiting a response. The booking owner receives confirmation, the host receives a notification, and the invitee receives an email with the event details and calendar attachment.
5. The invitation email's Accept and Reject links open a response page; the response changes state only after the invitee confirms there. The action uses a random, single-use token whose hash is stored in the database. `POST /api/invitations/[token]/[decision]` accepts only a still-pending invitation, clears its token, and sets its status to `accepted` or `rejected`.
6. The booking owner is emailed the invitee's decision. `accepted` continues to reserve the time. `rejected` releases it immediately, so that same slot can be booked again. If notification email fails, the recorded response remains saved and the result page reports the email failure.
7. If Gmail is unavailable during booking, the saved booking remains in the database and the booking UI reports that email could not be sent.

## Accounts and sessions

- Registration validates the name, email, and password, hashes passwords with bcrypt, and creates a signed session cookie after successful registration. Login verifies the password and creates the same session.
- The session cookie is signed, `httpOnly`, and checked against the database on requests. Disabled or deleted accounts can no longer use their session.
- Sign-out clears the session cookie. Booking and account APIs require authentication; invitation responses are authorized by the single-use invitation token instead.

## Booking management

- `/bookings` lists the signed-in user's bookings. Pending invitations appear as awaiting a response. Owners can cancel future pending, accepted, or confirmed bookings; cancellation invalidates any outstanding invitation token and sends cancellation email with a calendar cancellation attachment.
- `/admin` is restricted to admins. It lists users and bookings; admins can promote/demote, disable/enable, or delete other users, and cancel bookings. Deleting a user cancels their future active bookings. Admins cannot change or delete their own account.
- The booking `status` column supports `pending`, `accepted`, `rejected`, `confirmed`, and `cancelled`. The partial unique index reserves a time for pending, accepted, and confirmed bookings; rejected and cancelled bookings no longer block it. Existing confirmed bookings remain compatible.

## Main endpoints

- `GET /api/slots`: generated slots and availability.
- `POST /api/bookings`, `GET /api/bookings`: create and list the signed-in user's bookings.
- `DELETE /api/bookings/[id]`: cancel an owned booking or an admin-cancelled booking.
- `POST /api/invitations/[token]/[decision]`: accept or reject a pending invitation.
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`: account and session actions.
- `/api/admin/users`, `/api/admin/users/[id]`, `/api/admin/bookings`: admin-only user and booking management.

## Configuration and database

- Scheduling defaults are in `src/lib/config.ts`: `Asia/Manila`, weekdays, 9:00 a.m. to 5:00 p.m., 30-minute slots, 21 days ahead, and two hours minimum notice. Host name, event title, and timezone can be overridden with environment variables.
- `schema.sql` defines users and bookings, including invite email, invite-token hash, booking status, and the partial unique index for active slot reservations. `npm run db:migrate` applies the schema idempotently and optionally bootstraps the admin account.
- Booking and invitation emails include `.ics` calendar attachments. Host notifications go to `HOST_EMAIL` or, if unset, `GMAIL_USER`.
