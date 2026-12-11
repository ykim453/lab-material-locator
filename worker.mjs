const maxBytes = 1700000;
const noCache = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const reply = (body, status = 200) => Response.json(body, { status, headers: noCache });
const error = (status, message) => reply({ error: message }, status);
const allowedActions = new Set(['등록', '수정', '위치 이동', '삭제', '엑셀 등록']);

function validText(value, max, min = 0) {
  return typeof value === 'string' && value.length <= max && value.trim().length >= min;
}

function validState(state) {
  if (!state || !Array.isArray(state.materials) || !Array.isArray(state.history) ||
      state.materials.length > 5000 || state.history.length > 250) return false;
  const ids = new Set();
  const keys = new Set();
  for (const item of state.materials) {
    if (!item || !validText(item.id, 80, 1) || !validText(item.name, 120, 1) || !validText(item.spec, 100) ||
        !validText(item.unit, 30) || !validText(item.location, 100, 1) || !validText(item.note, 400) ||
        item.location === '__new' || (item.sample !== undefined && typeof item.sample !== 'boolean') ||
        !Number.isFinite(item.qty) || item.qty < 0 || item.qty > 999999999) return false;
    const key = JSON.stringify([item.name, item.spec, item.location].map(value => value.trim().toLowerCase()));
    if (ids.has(item.id) || keys.has(key)) return false;
    ids.add(item.id);
    keys.add(key);
  }
  return state.history.every(entry => entry && allowedActions.has(entry.type) && validText(entry.text, 300) &&
    validText(entry.detail, 550) && validText(entry.date, 26, 20) && !Number.isNaN(Date.parse(entry.date)));
}

async function storedInventory(db) {
  const lookup = db.prepare('SELECT revision, snapshot FROM inventory WHERE id = 1');
  let saved = await lookup.first();
  if (!saved) {
    const state = initialState();
    const result = await db.prepare('INSERT INTO inventory (id, revision, snapshot) VALUES (1, 1, ?) ON CONFLICT DO NOTHING')
      .bind(JSON.stringify(state)).run();
    if (result.meta.changes === 1) return { revision: 1, state };
    saved = await lookup.first();
  }
  const state = JSON.parse(saved.snapshot);
  const updated = withUpdatedExamples(state);
  if (updated === state) return { revision: saved.revision, state };
  const revision = saved.revision + 1;
  const result = await db.prepare('UPDATE inventory SET revision = ?, snapshot = ? WHERE id = 1 AND revision = ?')
    .bind(revision, JSON.stringify(updated), saved.revision).run();
  if (result.meta.changes === 1) return { revision, state: updated };
  const latest = await lookup.first();
  return { revision: latest.revision, state: JSON.parse(latest.snapshot) };
}

async function inventory(request, env, url) {
  if (!request.headers.get('oai-authenticated-user-id')) return error(401, 'Sign-in required');
  if (request.method === 'GET') return reply(await storedInventory(env.DB));
  if (request.method !== 'PUT') return error(405, 'Method not allowed');
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return error(403, 'Request origin is not allowed');
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return error(415, 'Expected application/json');
  if (Number(request.headers.get('Content-Length')) > maxBytes) return error(413, 'Inventory is too large');
  if (!request.body) return error(400, 'Inventory body missing');
  const reader = request.body.getReader(), decoder = new TextDecoder();
  let payload = '', size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { await reader.cancel(); return error(413, 'Inventory is too large'); }
    payload += decoder.decode(value, { stream: true });
  }
  payload += decoder.decode();
  let body;
  try { body = JSON.parse(payload); }
  catch { return error(400, 'Invalid JSON'); }
  if (!body || !Number.isSafeInteger(body.revision) || body.revision < 0 || !validState(body.state)) return error(400, 'Invalid inventory fields');
  const next = body.revision + 1;
  const snapshot = JSON.stringify(body.state);
  const result = body.revision === 0
    ? await env.DB.prepare('INSERT INTO inventory (id, revision, snapshot) VALUES (1, 1, ?) ON CONFLICT DO NOTHING').bind(snapshot).run()
    : await env.DB.prepare('UPDATE inventory SET revision = ?, snapshot = ? WHERE id = 1 AND revision = ?').bind(next, snapshot, body.revision).run();
  return result.meta.changes === 1 ? reply({ revision: next }) : error(409, 'Inventory has changed');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/inventory') {
      try { return await inventory(request, env, url); }
      catch (cause) { console.error('Inventory storage failure', cause.message); return error(500, 'Storage unavailable'); }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return error(405, 'Method not allowed');
    const asset = assets[url.pathname];
    if (!asset) return error(404, 'Not found');
    return new Response(request.method === 'HEAD' ? null : asset[1], {
      headers: { ...noCache, 'Content-Type': asset[0], 'Referrer-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; connect-src 'self'" }
    });
  }
};
