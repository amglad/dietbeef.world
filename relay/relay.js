// The BEEFKART relay. It runs on Cloudflare, not on dietbeef.world, and does one job:
// passing messages between the players in a room. It never sees names or saves anything
// about anyone. The game itself is in the beefkart folder.
//
//   POST /new        makes a room, and answers with its code: { "code": "MOO7" }
//   /room/MOO7?key=  joins it (a WebSocket). The key is a random id each device makes
//                    up, so that one that drops out can come back to its own place
import { DurableObject } from 'cloudflare:workers';

const SITES = ['https://dietbeef.world', 'https://www.dietbeef.world']; // the only pages that may use it
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0 or O, 1 or I, which look alike
const MOST = 8;            // players in a room
const LONGEST = 400;       // characters in a message
const FASTEST = 40;        // messages a second from one player, before some are ignored
const EMPTY = 10 * 60e3;   // how long an empty room is kept
const COUNTDOWN = 5000;    // from someone pressing start to MOOO!

const allowed = (site, env) => SITES.includes(site) || (env.LOCAL && /^http:\/\/localhost(:\d+)?$/.test(site || ''));

export default {
  async fetch(request, env) {
    const url = new URL(request.url), site = request.headers.get('Origin');
    if (url.pathname === '/') return new Response('The BEEFKART relay is running.');
    if (!allowed(site, env)) return new Response('Not from here', { status: 403 });
    const headers = { 'Access-Control-Allow-Origin': site, Vary: 'Origin' };

    if (url.pathname === '/new' && request.method === 'POST') {
      for (let tries = 0; tries < 8; tries++) {
        const code = [...crypto.getRandomValues(new Uint8Array(4))].map((n) => LETTERS[n % LETTERS.length]).join('');
        if (await env.ROOMS.getByName(code).make()) return Response.json({ code }, { headers });
      }
      return new Response('No room free', { status: 503, headers });
    }

    const [, code] = url.pathname.match(/^\/room\/([A-Z2-9]{4})$/) || [];
    if (code && request.headers.get('Upgrade') === 'websocket') return env.ROOMS.getByName(code).fetch(request);
    return new Response('Nothing here', { status: 404, headers });
  },
};

export class Room extends DurableObject {
  // Someone wants this code. True if it was free, and it's theirs now
  async make() {
    if (await this.ctx.storage.get('places')) return false;
    await this.ctx.storage.put('places', []); // whose key has which place
    await this.ctx.storage.setAlarm(Date.now() + EMPTY);
    return true;
  }

  async fetch(request) {
    const [theirs, ours] = Object.values(new WebSocketPair());
    const key = new URL(request.url).searchParams.get('key') || '';
    const refuse = (why) => { ours.accept(); ours.send(JSON.stringify({ t: 'no', why })); ours.close(4000, why); return new Response(null, { status: 101, webSocket: theirs }); };
    const places = await this.ctx.storage.get('places');
    if (!places) return refuse('no room');
    if (!/^[a-z0-9]{8,40}$/.test(key)) return refuse('bad key');

    let place = places.indexOf(key);
    if (place < 0) { // new here: a place nobody has had, or else one whose player is gone
      const here = new Set(this.players());
      place = places.length < MOST ? places.length : places.findIndex((_, n) => !here.has(n));
      if (place < 0) return refuse('full');
      places[place] = key;
      await this.ctx.storage.put('places', places);
    }
    for (const old of this.ctx.getWebSockets(String(place))) old.close(4001, 'came back'); // the same player's lost connection
    this.ctx.acceptWebSocket(ours, [String(place)]); // (this way Cloudflare can put a quiet room to sleep)
    ours.serializeAttachment({ place });
    await this.ctx.storage.deleteAlarm();
    ours.send(JSON.stringify({ t: 'you', place, now: Date.now(), race: await this.ctx.storage.get('race') || null }));
    this.tellAll();
    return new Response(null, { status: 101, webSocket: theirs });
  }

  sockets(except) { return this.ctx.getWebSockets().filter((s) => s !== except && s.readyState === WebSocket.OPEN); }
  players(except) { return [...new Set(this.sockets(except).map((s) => s.deserializeAttachment().place))].sort(); }
  send(text, except) { for (const s of this.sockets(except)) try { s.send(text); } catch { /* just left */ } }
  tellAll(except) { this.send(JSON.stringify({ t: 'here', places: this.players(except) }), except); }

  async webSocketMessage(socket, text) {
    if (typeof text !== 'string' || text.length > LONGEST) return;
    const now = Date.now(), { place } = socket.deserializeAttachment();
    // Too many from one player? (Counted in memory: it doesn't matter if a nap forgets it)
    const count = (this.counts ||= {})[place] ||= { since: now, sent: 0 };
    if (now - count.since > 1000) Object.assign(count, { since: now, sent: 0 });
    if (++count.sent > FASTEST) return;

    // Where a kart is: passed straight on to everyone else, with whose it is in front
    if (text[0] === '[') return this.send(`[${place},${text.slice(1)}`, socket);
    let message;
    try { message = JSON.parse(text); } catch { return; }
    if (message?.t === 'ping') socket.send(JSON.stringify({ t: 'pong', sent: Number(message.sent) || 0, now })); // so everyone can agree on the time
    else if (message?.t === 'start') {
      const before = await this.ctx.storage.get('race');
      const race = { at: now + COUNTDOWN, places: this.players() };
      if ((before && now < before.at) || race.places.length < 2) return; // two people pressed it at once, or nobody to race
      await this.ctx.storage.put('race', race);
      this.send(JSON.stringify({ t: 'race', race }));
    }
  }

  async webSocketClose(socket) {
    this.tellAll(socket);
    if (!this.sockets(socket).length) await this.ctx.storage.setAlarm(Date.now() + EMPTY);
  }
  webSocketError(socket) { return this.webSocketClose(socket); }

  async alarm() { if (!this.sockets().length) await this.ctx.storage.deleteAll(); }
}
