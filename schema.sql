CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (email);
CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_start timestamptz NOT NULL,
  slot_end timestamptz NOT NULL,
  guest_name text NOT NULL,
  guest_email text NOT NULL,
  invite_email text,
  invite_token_hash text,
  guest_timezone text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'confirmed',
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS invite_email text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS invite_token_hash text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'confirmed';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_slot_start_key;
DROP INDEX IF EXISTS bookings_active_slot_key;
CREATE UNIQUE INDEX bookings_active_slot_key ON bookings (slot_start) WHERE status IN ('confirmed', 'pending', 'accepted');
CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings (user_id)
