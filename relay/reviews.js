// The reviews people leave at dietbeef.world/reviews/, kept in a small database on Cloudflare.
// The page itself is in the reviews folder, and relay.js passes its requests here.
//
//   GET    /reviews       the newest reviews: [{ id, name, what, text, at }]
//   POST   /reviews       leaves one, sent as { id, name, what, text }
//   DELETE /reviews/<id>  deletes one. Only for Mitch, with the owner's key
import { Limited, isOwner, sender } from './limits.js';

const NEWEST = 300;        // reviews sent to the page
const NAME = 40, TEXT = 500; // longest name and review, in characters
const EACH = 20, ALL = 300; // reviews an hour, from one person and from everyone
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// Text with nothing in it that could break the page's layout: no invisible control
// characters, no towers of accents, and not too many empty or very short lines
const tidy = (text) => {
  const clean = String(text ?? '').normalize('NFC').replace(/\r\n?/g, '\n')
    .replace(/(?![\n\u200c\u200d])[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/gu, '').replace(/(\p{M}{3})\p{M}+/gu, '$1')
    .replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return clean.split('\n').length > 12 ? clean.replace(/\n+/g, ' ') : clean;
};

export async function reviews(request, env, path, headers) {
  const book = env.REVIEWS.getByName('all'), id = path.split('/')[2];
  const no = (status, why) => new Response(why, { status, headers });

  if (request.method === 'GET' && !id) return Response.json(await book.newest(), { headers: { ...headers, 'Cache-Control': 'no-store' } });

  if (request.method === 'POST' && !id) {
    const body = await request.text();
    if (body.length > 10000) return no(413, 'Too long');
    let sent;
    try { sent = JSON.parse(body); } catch { return no(400, 'Not a review'); }
    const review = { id: String(sent?.id), name: tidy(sent?.name).replace(/\n+/g, ' '), what: String(sent?.what), text: tidy(sent?.text) };
    if (!ID.test(review.id) || !/^[a-z0-9-]{1,30}$/.test(review.what) || ![review.name, review.text].every((words) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(words))
      || review.name.length > NAME || review.text.length > TEXT) return no(400, 'Not a review');
    const saved = await book.add(review, sender(request));
    return saved ? Response.json(saved, { headers }) : no(429, 'Too many');
  }

  if (request.method === 'DELETE' && ID.test(id)) {
    if (!await isOwner(request)) return no(403, 'Not the owner');
    await book.remove(id);
    return new Response(null, { status: 204, headers });
  }
  return no(404, 'Nothing here');
}

export class Reviews extends Limited {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql.exec('CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, name TEXT, what TEXT, text TEXT, at INTEGER)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS reviews_at ON reviews (at)');
  }

  newest() { return this.sql.exec('SELECT id, name, what, text, at FROM reviews ORDER BY at DESC LIMIT ?', NEWEST).toArray(); }

  // Saves a review and returns it, or null if there have been too many
  async add({ id, name, what, text }, address) {
    const saved = () => this.sql.exec('SELECT id, name, what, text, at FROM reviews WHERE id = ?', id).toArray()[0];
    if (saved()) return saved(); // sent twice, because the first answer got lost
    if (await this.tooMany(address, EACH, ALL)) return null;
    this.sql.exec('INSERT OR IGNORE INTO reviews VALUES (?, ?, ?, ?, ?)', id, name, what, text, Date.now());
    return saved();
  }

  remove(id) { this.sql.exec('DELETE FROM reviews WHERE id = ?', id); }
}
