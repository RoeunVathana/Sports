import { get, run } from './db.js';

export const V1_SCHEMA_SQL = `
create table if not exists venues (
  id bigserial primary key,
  name text not null,
  slug text not null unique,
  city text not null default 'Phnom Penh',
  address text not null default '',
  timezone text not null default 'Asia/Phnom_Penh',
  currency text not null default 'KHR',
  phone text not null default '+855 16 212 268',
  status text not null default 'ACTIVE' check (status in ('DRAFT','PENDING_REVIEW','CHANGES_REQUESTED','APPROVED','ACTIVE','SUSPENDED','CLOSED')),
  rating numeric(3,2) not null default 4.90,
  facilities jsonb not null default '[]'::jsonb,
  rules text not null default '',
  cancellation_policy text not null default 'Free cancellation up to 6 hours before kickoff.',
  emergency_contact text not null default '+855 16 212 268',
  owner_id bigint references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table pitches add column if not exists venue_id bigint references venues(id) on delete set null;
alter table pitches add column if not exists panorama_360 text not null default '';
alter table pitches add column if not exists slot_hours integer not null default 1;
alter table pitches add column if not exists day_price_cents integer not null default 1000;
alter table pitches add column if not exists evening_price_cents integer not null default 1500;
alter table pitches add column if not exists weekend_day_price_cents integer not null default 1500;
alter table pitches add column if not exists weekend_evening_price_cents integer not null default 2000;
alter table pitches add column if not exists evening_start_hour integer not null default 17;
alter table pitches add column if not exists custom_hour_prices jsonb not null default '{}'::jsonb;
alter table pitches add column if not exists disabled_hours jsonb not null default '[]'::jsonb;
alter table players add column if not exists team_id bigint references teams(id) on delete set null;
alter table players add column if not exists rating integer not null default 80;
alter table players add column if not exists badge text not null default '';
alter table players add column if not exists mvp_count integer not null default 0;
alter table players add column if not exists goals integer not null default 0;
alter table players add column if not exists assists integer not null default 0;
alter table players add column if not exists matches_played integer not null default 0;
create index if not exists idx_players_team_id on players(team_id);
alter table bookings add column if not exists booking_code text;
alter table bookings add column if not exists buffer_minutes integer not null default 15;
alter table bookings add column if not exists deposit_cents integer not null default 0;
alter table bookings add column if not exists balance_due_cents integer not null default 0;
alter table bookings add column if not exists checked_in_at timestamptz;
alter table bookings add column if not exists coupon_code text;
alter table bookings add column if not exists coupon_discount_cents integer not null default 0;

create table if not exists coupons (
  id bigserial primary key,
  code text not null unique,
  title text not null,
  kind text not null default 'PERCENT',
  value integer not null,
  min_hours integer not null default 1,
  min_subtotal_cents integer not null default 0,
  max_uses integer not null default 500,
  used_count integer not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists idx_bookings_code on bookings(booking_code) where booking_code is not null;

create table if not exists maintenance_blocks (
  id bigserial primary key,
  venue_id bigint references venues(id) on delete cascade,
  pitch_id bigint not null references pitches(id) on delete cascade,
  date text not null,
  start_hour integer not null,
  end_hour integer not null,
  kind text not null default 'MAINTENANCE' check (kind in ('MAINTENANCE','PRIVATE_EVENT','WEATHER')),
  reason text not null default '',
  created_by bigint references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_blocks_pitch_date on maintenance_blocks(pitch_id, date);

create table if not exists slot_holds (
  id uuid primary key default gen_random_uuid(),
  pitch_id bigint not null references pitches(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  date text not null,
  start_hour integer not null,
  hours integer not null check (hours between 1 and 4),
  buffer_minutes integer not null default 15,
  price_cents integer not null,
  status text not null default 'HELD' check (status in ('HELD','CONVERTED','EXPIRED','RELEASED')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_holds_pitch_date on slot_holds(pitch_id, date, status);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  booking_id bigint references bookings(id) on delete set null,
  order_id bigint references orders(id) on delete set null,
  user_id bigint not null references users(id) on delete cascade,
  provider text not null default 'mock_khqr',
  gateway_ref text not null,
  idempotency_key text not null unique,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'USD',
  mode text not null default 'FULL' check (mode in ('FULL','DEPOSIT')),
  status text not null default 'INITIATED' check (status in ('INITIATED','REQUIRES_ACTION','AUTHORIZED','CAPTURED','FAILED','CANCELLED','PARTIALLY_REFUNDED','REFUNDED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id) on delete cascade,
  booking_id bigint references bookings(id) on delete set null,
  amount_cents integer not null check (amount_cents > 0),
  reason text not null,
  status text not null default 'PENDING_APPROVAL' check (status in ('PENDING_APPROVAL','APPROVED','COMPLETED','FAILED','REJECTED')),
  requested_by bigint references users(id) on delete set null,
  approved_by bigint references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists ledger_entries (
  id bigserial primary key,
  ref_type text not null,
  ref_id text not null,
  account text not null,
  direction text not null check (direction in ('DEBIT','CREDIT')),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'USD',
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_ledger_ref on ledger_entries(ref_type, ref_id);

create table if not exists matches (
  id bigserial primary key,
  booking_id bigint unique references bookings(id) on delete cascade,
  team_id bigint references teams(id) on delete set null,
  captain_id bigint not null references users(id) on delete cascade,
  title text not null,
  date text not null,
  start_hour integer not null,
  hours integer not null default 1,
  status text not null default 'SCHEDULED' check (status in ('DRAFT','SCHEDULED','CHECK_IN_OPEN','CHECKED_IN','IN_PROGRESS','FINISHED','COMPLETED','CANCELLED','WEATHER_CANCELLED','NO_SHOW','DISPUTED')),
  invite_code text not null unique,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists match_rsvps (
  id bigserial primary key,
  match_id bigint not null references matches(id) on delete cascade,
  user_id bigint references users(id) on delete cascade,
  guest_name text not null default '',
  status text not null default 'ACCEPTED' check (status in ('INVITED','ACCEPTED','DECLINED','LATE')),
  updated_at timestamptz not null default now(),
  unique (match_id, user_id)
);

create table if not exists check_ins (
  id bigserial primary key,
  booking_id bigint not null references bookings(id) on delete cascade,
  staff_id bigint not null references users(id) on delete cascade,
  qr_code text not null,
  balance_collected_cents integer not null default 0,
  notes text not null default '',
  checked_in_at timestamptz not null default now()
);

create table if not exists disputes (
  id bigserial primary key,
  booking_id bigint references bookings(id) on delete set null,
  user_id bigint not null references users(id) on delete cascade,
  category text not null,
  status text not null default 'OPEN' check (status in ('OPEN','TRIAGED','INVESTIGATING','WAITING_FOR_CUSTOMER','WAITING_FOR_VENUE','RESOLVED','CLOSED')),
  priority text not null default 'MEDIUM' check (priority in ('LOW','MEDIUM','HIGH','URGENT')),
  summary text not null,
  resolution text not null default '',
  assigned_to bigint references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists approval_requests (
  id bigserial primary key,
  action_type text not null,
  entity_type text not null,
  entity_id text not null,
  payload jsonb not null default '{}'::jsonb,
  reason text not null,
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED')),
  maker_id bigint not null references users(id) on delete cascade,
  checker_id bigint references users(id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table if not exists audit_events (
  id bigserial primary key,
  actor_id bigint references users(id) on delete set null,
  actor_role text not null default 'system',
  ip text not null default '',
  entity_type text not null,
  entity_id text not null,
  action text not null,
  before_json jsonb,
  after_json jsonb,
  reason text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_created on audit_events(created_at desc);

create table if not exists notifications (
  id bigserial primary key,
  user_id bigint not null references users(id) on delete cascade,
  channel text not null default 'in_app',
  event_type text not null,
  dedupe_key text unique,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists tournaments (
  id bigserial primary key,
  name text not null,
  season text not null default '2026',
  format text not null default '9v9',
  status text not null default 'ACTIVE',
  bracket jsonb not null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists friendly_results (
  id bigserial primary key,
  home_team text not null,
  home_logo text not null default '⚡',
  home_score integer not null default 0,
  away_team text not null,
  away_logo text not null default '🦁',
  away_score integer not null default 0,
  format text not null default '9v9',
  pitch_name text not null default 'Sunny Stadium 9v9',
  match_date text not null,
  match_time text not null default '19:00',
  status text not null default 'FT',
  scorers text not null default '',
  mvp text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists community_posts (
  id bigserial primary key,
  user_id bigint not null references users(id) on delete cascade,
  team_id bigint references teams(id) on delete set null,
  kind text not null default 'FIND_MATCH' check (kind in ('FIND_MATCH','FIND_PLAYERS','GENERAL','RECAP')),
  title text not null,
  body text not null default '',
  image text not null default '',
  format text not null default '9v9',
  match_date text not null default '',
  match_time text not null default '',
  location text not null default 'Sunny Stadium 9v9 · Phnom Penh',
  skill_level text not null default 'Friendly',
  spots_needed integer not null default 1,
  status text not null default 'OPEN' check (status in ('OPEN','FILLED')),
  created_at timestamptz not null default now()
);
create index if not exists idx_community_posts_id on community_posts(id desc);

create table if not exists community_post_likes (
  post_id bigint not null references community_posts(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists community_post_joins (
  post_id bigint not null references community_posts(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists community_post_comments (
  id bigserial primary key,
  post_id bigint not null references community_posts(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_community_comments_post on community_post_comments(post_id, id asc);

create table if not exists community_chat_messages (
  id bigserial primary key,
  channel text not null default 'find-match',
  user_id bigint not null references users(id) on delete cascade,
  body text not null,
  match_tag text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_community_chat_channel on community_chat_messages(channel, id desc);

create table if not exists site_settings (
  key text primary key,
  value text not null default '',
  updated_by bigint references users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists finance_transactions (
  id bigserial primary key,
  kind text not null check (kind in ('INCOME','EXPENSE')),
  category text not null default 'General',
  title text not null,
  amount_cents integer not null check (amount_cents > 0),
  payment_method text not null default 'Cash',
  tx_date text not null,
  note text not null default '',
  created_by bigint references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_finance_tx_date on finance_transactions(tx_date desc, id desc);
`;

export async function seedV1() {
  let venue = await get("SELECT id FROM venues WHERE slug = 'sunny-stadium-9v9'");
  if (!venue) {
    const owner = await get("SELECT id FROM users WHERE role = 'owner' ORDER BY id LIMIT 1");
    venue = await get(
      `INSERT INTO venues (name, slug, city, address, timezone, currency, phone, status, rating, facilities, rules, cancellation_policy, emergency_contact, owner_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 4.95, ?::jsonb, ?, ?, ?, ?) RETURNING id`,
      'Sunny Stadium 9v9',
      'sunny-stadium-9v9',
      'Phnom Penh',
      'Street 271, Sen Sok, Phnom Penh, Cambodia',
      'Asia/Phnom_Penh',
      process.env.CURRENCY || 'USD',
      '+855 16 212 268',
      JSON.stringify(['Floodlights', 'Free Parking', 'Changing Rooms', 'Hot Showers', 'Clean Toilets', 'First Aid Kit', 'Spectator Seating', 'Match Café & Drinks']),
      'Turf/AG boots only (no metal studs). Arrive 15 minutes early for QR check-in.',
      'Free cancellation or reschedule up to 6 hours before kickoff. Weather cancellations receive 100% refund or free reschedule.',
      '+855 16 212 268 · Nearest clinic: Royal Phnom Penh Hospital (8 min)',
      owner?.id || null
    );
  }
  await run('UPDATE pitches SET venue_id = ? WHERE venue_id IS NULL', venue.id);

  const hasTournament = await get('SELECT id FROM tournaments LIMIT 1');
  if (!hasTournament) {
    const defaultBracket = {
      r16: [
        { id: 'r16-1', a: { name: 'Sunny Strikers', logo: '⚡' }, b: { name: 'Phnom Penh FC', logo: '🦁' }, sa: 2, sb: 1 },
        { id: 'r16-2', a: { name: 'Mekong United', logo: '🐬' }, b: { name: 'Night Owls', logo: '🦉' }, sa: 3, sb: 1 },
        { id: 'r16-3', a: { name: 'Angkor Warriors', logo: '🛡️' }, b: { name: 'Sen Sok Stars', logo: '⭐' }, sa: 3, sb: 2 },
        { id: 'r16-4', a: { name: 'Emerald 9v9', logo: '💚' }, b: { name: 'Riverside SC', logo: '🌊' }, sa: 2, sb: 0 },
        { id: 'r16-5', a: { name: 'Golden Eagles', logo: '🦅' }, b: { name: 'Kandal Rovers', logo: '🔥' }, sa: 1, sb: 0 },
        { id: 'r16-6', a: { name: 'Olympic FC', logo: '🏟️' }, b: { name: 'Chroy Changvar', logo: '⚓' }, sa: 4, sb: 0 },
        { id: 'r16-7', a: { name: 'Toul Kork City', logo: '🏙️' }, b: { name: 'BKK Legends', logo: '👑' }, sa: 1, sb: 2 },
        { id: 'r16-8', a: { name: 'Vientiane FC', logo: '🐉' }, b: { name: 'Sunset Athletic', logo: '🌅' }, sa: 2, sb: 1 }
      ],
      qf: [
        { id: 'qf-1', a: { name: 'Sunny Strikers', logo: '⚡' }, b: { name: 'Mekong United', logo: '🐬' }, sa: 1, sb: 2 },
        { id: 'qf-2', a: { name: 'Angkor Warriors', logo: '🛡️' }, b: { name: 'Emerald 9v9', logo: '💚' }, sa: 3, sb: 2 },
        { id: 'qf-3', a: { name: 'Golden Eagles', logo: '🦅' }, b: { name: 'Olympic FC', logo: '🏟️' }, sa: 0, sb: 2 },
        { id: 'qf-4', a: { name: 'BKK Legends', logo: '👑' }, b: { name: 'Vientiane FC', logo: '🐉' }, sa: 0, sb: 2 }
      ],
      sf: [
        { id: 'sf-1', a: { name: 'Mekong United', logo: '🐬' }, b: { name: 'Angkor Warriors', logo: '🛡️' }, sa: 1, sb: 0 },
        { id: 'sf-2', a: { name: 'Olympic FC', logo: '🏟️' }, b: { name: 'Vientiane FC', logo: '🐉' }, sa: 1, sb: 2 }
      ],
      third: { id: 'third', a: { name: 'Angkor Warriors', logo: '🛡️' }, b: { name: 'Olympic FC', logo: '🏟️' }, sa: 2, sb: 1 },
      final: { id: 'final', a: { name: 'Mekong United', logo: '🐬' }, b: { name: 'Vientiane FC', logo: '🐉' }, sa: 2, sb: 1 }
    };
    await run(
      `INSERT INTO tournaments (name, season, format, status, bracket) VALUES (?, ?, ?, 'ACTIVE', ?::jsonb)`,
      'Sunny Cup 2026',
      'Knockout Stage',
      '9v9',
      JSON.stringify(defaultBracket)
    );
  }

  const hasFriendly = await get('SELECT id FROM friendly_results LIMIT 1');
  if (!hasFriendly) {
    const seeds = [
      ['Sunny Strikers', '⚡', 4, 'Phnom Penh FC', '🦁', 2, '9v9', 'Sunny Stadium 9v9', '2026-12-12', '19:00', 'FT', "Dara 12', 41', Sokha 28', Rithy 66' • Visal 19', Piseth 55'", 'Dara'],
      ['Mekong United', '🐬', 3, 'Angkor Warriors', '🛡️', 3, '9v9', 'Sunny Stadium 9v9', '2026-12-14', '20:00', 'FT', "Nara 8', 51', Kosal 74' • Chantha 22', 39', Borey 79'", 'Chantha'],
      ['Sen Sok Stars', '⭐', 2, 'Emerald 9v9', '💚', 1, '9v9', 'Sunny Stadium 9v9', '2026-12-16', '18:00', 'FT', "Sovann 17', 63' • Vanna 44'", 'Sovann'],
      ['Golden Eagles', '🦅', 5, 'Olympic FC', '🏟️', 2, '11v11', 'Sunny Stadium 9v9', '2026-12-17', '19:30', 'FT', "Bora 9', 26', 60', Pheak 48', Tola 82' • Khem 33', Meng 71'", 'Bora'],
      ['BKK Legends', '👑', 2, 'Night Owls', '🦉', 2, '9v9', 'Sunny Stadium 9v9', '2026-12-18', '19:00', 'LIVE', "Vichea 18', 54' • Ratanak 31', Daro 62'", 'Vichea'],
      ['Riverside SC', '🌊', 0, 'Toul Kork City', '🏙️', 0, '9v9', 'Sunny Stadium 9v9', '2026-12-20', '18:30', 'UPCOMING', 'Friendly Evening Kickoff · Floodlights On', '']
    ];
    for (const s of seeds) {
      await run(
        `INSERT INTO friendly_results (home_team, home_logo, home_score, away_team, away_logo, away_score, format, pitch_name, match_date, match_time, status, scorers, mvp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ...s
      );
    }
  }

  const hasCoupon = await get('SELECT id FROM coupons LIMIT 1');
  if (!hasCoupon) {
    const couponSeeds = [
      ['SUNNY20', '20% Off Any Stadium Booking', 'PERCENT', 20, 1, 0, 500],
      ['NIGHT15', '15% Off Evening Floodlights', 'PERCENT', 15, 1, 0, 500],
      ['SAVE5', '$5.00 Off 2+ Hour Match', 'FIXED', 500, 2, 1500, 300],
      ['CLUB10', '10% Off Club Squad Special', 'PERCENT', 10, 1, 0, 1000]
    ];
    for (const c of couponSeeds) {
      await run(
        `INSERT INTO coupons (code, title, kind, value, min_hours, min_subtotal_cents, max_uses)
         VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (code) DO NOTHING`,
        ...c
      );
    }
  }

  const hasCommunityPost = await get('SELECT id FROM community_posts LIMIT 1');
  if (!hasCommunityPost) {
    const seedUser = await get('SELECT id FROM users ORDER BY id ASC LIMIT 1');
    const seedTeam = await get('SELECT id FROM teams ORDER BY id ASC LIMIT 1');
    if (seedUser) {
      const today = new Date().toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      const postSeeds = [
        ['FIND_MATCH', 'Looking for 9v9 Friendly Opponent Tonight! ⚽', 'Sunny Strikers have pitch booked under floodlights. Split field fee 50/50, clean friendly game, cold water included!', '9v9', today, '19:00', 'Sunny Stadium 9v9 · Phnom Penh', 'Friendly', 1],
        ['FIND_PLAYERS', 'Need 2 Midfielders + 1 GK for Saturday 9v9 🧤', 'Two of our regulars are out this weekend. All skill levels welcome — drop your position in the comments or hit I\'m In!', '9v9', tomorrow, '18:00', 'Sunny Stadium 9v9 · Sen Sok', 'Competitive', 3],
        ['RECAP', 'Awesome 4-2 Floodlight Friendly Last Night! 🔥', 'Huge respect to Phnom Penh FC for the great sportsmanship. Let\'s book a rematch next week!', '9v9', today, '20:00', 'Sunny Stadium 9v9', 'Friendly', 1]
      ];
      for (const p of postSeeds) {
        await run(
          `INSERT INTO community_posts (user_id, team_id, kind, title, body, format, match_date, match_time, location, skill_level, spots_needed)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          seedUser.id, seedTeam?.id || null, ...p
        );
      }
    }
  }

  const hasCommunityChat = await get('SELECT id FROM community_chat_messages LIMIT 1');
  if (!hasCommunityChat) {
    const seedUser = await get('SELECT id FROM users ORDER BY id ASC LIMIT 1');
    if (seedUser) {
      const chatSeeds = [
        ['find-match', 'Hey everyone! Who is up for a 9v9 friendly match tonight at 7:00 PM at Sunny Stadium?', '9v9 · 19:00'],
        ['find-players', 'Need 1 Goalkeeper and 1 Left Winger for tomorrow 6PM match — pitch is already reserved!', 'Need 2 Players'],
        ['general', 'Welcome to Sunny Sport Club live chat! Post your match invites, find teammates, and talk football.', 'Club Lounge']
      ];
      for (const [ch, msg, tag] of chatSeeds) {
        await run(
          'INSERT INTO community_chat_messages (channel, user_id, body, match_tag) VALUES (?, ?, ?, ?)',
          ch, seedUser.id, msg, tag
        );
      }
    }
  }
}
