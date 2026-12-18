# PostgreSQL & pgAdmin Setup

Sunny Sport Club uses PostgreSQL (`DATABASE_URL` in `.env.local`).

## Connect in pgAdmin
1. Open **pgAdmin 4** → **Register → Server**.
2. Enter your PostgreSQL host, port (`5432` or `6543`), database name, username, and password from `DATABASE_URL`.
3. All tables (`users`, `sessions`, `products`, `cart_items`, `orders`, `order_items`, `pitches`, `bookings`, `players`, `teams`, `team_members`, `team_requests`, `password_resets`, `otp_codes`) are auto-created by `apps/api/src/core/schema.js` on startup and can be inspected or queried directly in pgAdmin.
