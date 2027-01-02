// BEEFKART's global leaderboard: the best time trials anyone has driven, each with its ghost,
// kept in a small database on Cloudflare. The game is in the beefkart folder, and relay.js
// passes its requests here. <list> is a track and its version, like "farm-2-150cc" (timesFor in game.js).
//
//   GET    /times/<list>       the ten best: [{ id, time, laps, cow, kart, name }]
//   GET    /times/<list>/<id>  the ghost of one of them, as text
//   POST   /times/<list>       sends one in, as { id, time, laps, cow, kart, name, tape }.
//                              The answer: { place, rows }, its place (1 to 10, or null) and the ten best
//   DELETE /times/<list>/<id>  deletes one. Only for Mitch, with the same key as for the reviews
import { GATES } from './gates.js';
import { Limited, isOwner, sender } from './limits.js';

const SHOWN = 10, KEPT = 50; // for each list. (The rest move up if one is deleted)
const EACH = 120, ALL = 2000; // sent in an hour, by one person and by everyone
const COWS = ['dietbeef', 'sirloin', 'chuck', 'patty', 'tbone', 'brisket', 'slider', 'mignon'], KARTS = ['classic', 'tractor', 'burger', 'milk', 'hay', 'grill'];
const ID = /^[a-z0-9]{8,16}$/;
const TICK = 0.1, FRAME = 7; // a ghost: how often it was filmed, in seconds, and how many bytes each time (see game.js)
const MISSED = 3; // how many gates in a row a run can skip, for shortcuts

// What a player's name can have in it
export const cleanName = (name) => String(name || '').toUpperCase().replace(/[^A-Z0-9 /:;()$&@".,?!'-]/g, '').slice(0, 9).trim();

// Was this really driven? Its ghost has to be as long as its time says, and go all the way around
// the track, every lap. It can't stop a determined cheat, but it stops anyone just typing in a time
const driven = ({ time, laps, tape }, { fine, laps: count, rounds, least, gates }) => {
  if (!Number.isFinite(time) || time < least || time > 590 || !Array.isArray(laps) || laps.length !== count || !laps.every((lap) => Number.isFinite(lap) && lap > 0)) return false;
  if (Math.abs(laps.reduce((a, b) => a + b) - time) > 0.02) return false;
  const [main, extra = '', ...rest] = tape.split('.'); // (the extra is only for replays: 2 bytes each time)
  let bytes, more;
  try { [bytes, more] = [main, extra].map((text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))); } catch { return false; }
  if (rest.length || (more.length && more.length !== bytes.length / FRAME * 2)) return false;
  const frames = bytes.length / FRAME, all = gates.length * rounds;
  if (!Number.isInteger(frames) || Math.abs(frames * TICK - time) > 0.35) return false;
  let next = 0, met = 0;
  for (let n = 0; n < frames; n++) {
    const at = n * FRAME, x = (bytes[at] << 8 | bytes[at + 1]) / fine, y = (bytes[at + 2] << 8 | bytes[at + 3]) / fine;
    const near = (k) => { const [gx, gy, r] = gates[k % gates.length]; return Math.hypot(x - gx, y - gy) < r; };
    if (!n && !near(0)) return false; // (the first gate is the starting line)
    for (let k = next; k <= next + MISSED && k < all; k++) if (near(k)) { next = k + 1; met++; break; }
  }
  return next >= all - 1 && met > all * 0.7; // (it stops filming right at the line)
};

export async function times(request, env, path, headers) {
  const [, , list, id] = path.split('/'), book = env.TIMES.getByName('all');
  const no = (status, why) => new Response(why, { status, headers });
  if (!Object.hasOwn(GATES, list || '')) return no(404, 'No such track');

  if (request.method === 'GET' && !id) return Response.json(await book.best(list), { headers: { ...headers, 'Cache-Control': 'no-store' } });
  if (request.method === 'GET' && ID.test(id)) {
    const tape = await book.tape(list, id);
    return tape ? new Response(tape, { headers: { ...headers, 'Cache-Control': 'private, max-age=86400' } }) : no(404, 'No such ghost');
  }

  if (request.method === 'POST' && !id) {
    const body = await request.text();
    if (body.length > 80000) return no(413, 'Too long');
    let sent;
    try { sent = JSON.parse(body); } catch { return no(400, 'Not a time'); }
    if (!ID.test(sent?.id) || !COWS.includes(sent.cow) || !KARTS.includes(sent.kart) || typeof sent.tape !== 'string' || !driven(sent, GATES[list])) return no(400, 'Not a time');
    const answer = await book.add(list, { ...sent, name: cleanName(sent.name) }, sender(request));
    return answer ? Response.json(answer, { headers }) : no(429, 'Too many');
  }

  if (request.method === 'DELETE' && ID.test(id)) {
    if (!await isOwner(request)) return no(403, 'Not the owner');
    await book.remove(list, id);
    return new Response(null, { status: 204, headers });
  }
  return no(404, 'Nothing here');
}

export class Times extends Limited {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql.exec('CREATE TABLE IF NOT EXISTS times (id TEXT PRIMARY KEY, list TEXT, time REAL, laps TEXT, cow TEXT, kart TEXT, name TEXT, tape TEXT, at INTEGER)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS times_list ON times (list, time, at)');
  }

  best(list) {
    return this.sql.exec('SELECT id, time, laps, cow, kart, name FROM times WHERE list = ? ORDER BY time, at LIMIT ?', list, SHOWN).toArray().map((row) => ({ ...row, laps: JSON.parse(row.laps) }));
  }

  tape(list, id) { return this.sql.exec('SELECT tape FROM times WHERE list = ? AND id = ?', list, id).toArray()[0]?.tape; }

  // (Sent twice, because the first answer got lost? It's only saved once)
  async add(list, { id, time, laps, cow, kart, name, tape }, address) {
    if (await this.tooMany(address, EACH, ALL)) return null;
    this.sql.exec('INSERT OR IGNORE INTO times VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, list, time, JSON.stringify(laps), cow, kart, name, tape, Date.now());
    this.sql.exec('DELETE FROM times WHERE list = ? AND id NOT IN (SELECT id FROM times WHERE list = ? ORDER BY time, at LIMIT ?)', list, list, KEPT);
    const rows = this.best(list);
    return { place: rows.findIndex((row) => row.id === id) + 1 || null, rows };
  }

  remove(list, id) { this.sql.exec('DELETE FROM times WHERE list = ? AND id = ?', list, id); }
}
