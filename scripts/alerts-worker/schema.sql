-- D1 schema for the alerts engine (database cpt-alerts, bound as ALERTS). Apply with:
--   npx wrangler d1 execute cpt-alerts --remote --file scripts/alerts-worker/schema.sql
-- One row per browser that turned on alerts, and one per alert. Nothing else is stored: no IP, cookie or account.
CREATE TABLE IF NOT EXISTS subs (
  id TEXT PRIMARY KEY,        -- SHA-256 of the push address
  endpoint TEXT NOT NULL,     -- the browser's push address (Google, Mozilla, Apple or Microsoft push service)
  p256dh TEXT NOT NULL,       -- the browser's public key for encrypting messages to it
  auth TEXT NOT NULL,         -- the browser's message secret
  created INTEGER NOT NULL    -- ms since 1970, of the last sign-up or change
);
CREATE TABLE IF NOT EXISTS alerts (
  sub_id TEXT NOT NULL,
  sym TEXT NOT NULL,          -- coin ticker, e.g. BTC
  target REAL NOT NULL,       -- USD price
  dir TEXT NOT NULL CHECK (dir IN ('new', 'up', 'down')), -- fire when the price rises to (up) or falls to (down)
                              -- target; 'new' until the Worker's first price sets it
  created INTEGER NOT NULL,
  PRIMARY KEY (sub_id, sym)
);
