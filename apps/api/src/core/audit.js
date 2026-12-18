import { run } from './db.js';

export async function recordAudit({ actor, ip = '', entityType, entityId, action, before = null, after = null, reason = '' }, client = null) {
  const exec = client ? client.run : run;
  await exec(
    `INSERT INTO audit_events (actor_id, actor_role, ip, entity_type, entity_id, action, before_json, after_json, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?)`,
    actor?.id || null,
    actor?.role || 'system',
    ip,
    entityType,
    String(entityId),
    action,
    before ? JSON.stringify(before) : null,
    after ? JSON.stringify(after) : null,
    reason
  );
}

export async function notifyUser({ userId, eventType, dedupeKey, title, body, channel = 'in_app' }, client = null) {
  const exec = client ? client.run : run;
  await exec(
    `INSERT INTO notifications (user_id, channel, event_type, dedupe_key, title, body)
     VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (dedupe_key) DO NOTHING`,
    userId, channel, eventType, dedupeKey || null, title, body
  );
}
