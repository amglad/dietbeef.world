// The BEEFKART relay. It runs on Cloudflare, not on dietbeef.world, and does one job:
// passing messages between the players in a room. It never sees names or saves anything
// about anyone. The game itself is in the beefkart folder.
// (The site's reviews and the time trial leaderboard live on this server too. They're separate: see
// reviews.js and times.js.)
//
//   POST /new        makes a room, and answers with its code: { "code": "4071" }
//   /room/4071?key=&cow=&kart=  joins it (a WebSocket). The key is a random id each device
//                    makes up, so that one that drops out can come back to its own place
import { DurableObject } from 'cloudflare:workers';
import { reviews } from './reviews.js';
import { cleanName, times } from './times.js';
export { Reviews } from './reviews.js';
export { Times } from './times.js';

const SITES = ['https://dietbeef.world', 'https://www.dietbeef.world']; // the only pages that may use it
const DIGITS = 4;          // in a room's code. Only numbers, so nobody mistakes it for a name, or a name for it
const MOST = 8;            // players in a room, and cows to go around
const KARTS = 6, TRACKS = 8, SPEEDS = 3, ITEMS = 13;
const LONGEST = 2000;      // characters in a message
const FASTEST = 40;        // messages a second from one player, before some are ignored
const EMPTY = 10 * 60e3;   // how long an empty room is kept
const COUNTDOWN = 5000;    // from someone pressing start to MOOO!
const INTROS = { 6: 3000 }; // and longer for a track that's shown from above first (its `intro`, less the time there was to spare)

const allowed = (site, env) => SITES.includes(site) || (env.LOCAL && /^http:\/\/localhost(:\d+)?$/.test(site || ''));

export default {
  async fetch(request, env) {
    const url = new URL(request.url), site = request.headers.get('Origin');
    if (url.pathname === '/') return new Response('The BEEFKART relay is running. (15)');
    if (!allowed(site, env)) return new Response('Not from here', { status: 403 });
    const headers = { 'Access-Control-Allow-Origin': site, Vary: 'Origin' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (/^\/times\//.test(url.pathname)) return times(request, env, url.pathname, headers);
    if (/^\/reviews(\/|$)/.test(url.pathname)) return reviews(request, env, url.pathname, headers);

    if (url.pathname === '/new' && request.method === 'POST') {
      for (let tries = 0; tries < 8; tries++) {
        const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** DIGITS).padStart(DIGITS, '0');
        if (await env.ROOMS.getByName(code).make()) return Response.json({ code }, { headers });
      }
      return new Response('No room free', { status: 503, headers });
    }

    const [, code] = url.pathname.match(/^\/room\/(\d{4})$/) || [];
    if (code && request.headers.get('Upgrade') === 'websocket') return env.ROOMS.getByName(code).fetch(request);
    return new Response('Nothing here', { status: 404, headers });
  },
};

const number = (value, most) => { const n = Number(value); return Number.isInteger(n) && n >= 0 && n < most ? n : 0; };

export class Room extends DurableObject {
  // Someone wants this code. True if it was free, and it's theirs now
  async make() {
    if (await this.ctx.storage.get('seats')) return false;
    await this.ctx.storage.put('seats', []); // whose key has which place
    await this.ctx.storage.setAlarm(Date.now() + EMPTY);
    return true;
  }

  async fetch(request) {
    const [theirs, ours] = Object.values(new WebSocketPair()), asked = new URL(request.url).searchParams, key = asked.get('key') || '';
    const refuse = (why) => { ours.accept(); ours.send(JSON.stringify({ t: 'no', why })); ours.close(4000, why); return new Response(null, { status: 101, webSocket: theirs }); };
    const seats = await this.ctx.storage.get('seats');
    if (!seats) return refuse('no room');
    if (!/^[a-z0-9]{8,40}$/.test(key)) return refuse('bad key');

    let place = seats.indexOf(key);
    if (place < 0) { // new here: a place nobody has had, or else one whose player is gone
      const here = new Set(this.crew().map((p) => p.place));
      place = seats.length < MOST ? seats.length : seats.findIndex((_, n) => !here.has(n));
      if (place < 0) return refuse('full');
      seats[place] = key;
      await this.ctx.storage.put('seats', seats);
    }
    const lost = this.ctx.getWebSockets(String(place)); // the same player's old connection
    for (const old of lost) { old.serializeAttachment(null); old.close(4001, 'came back'); }
    // Everyone has a different cow: the one they asked for, or else the first one free
    const others = this.crew().map((p) => p.cow), wanted = number(asked.get('cow'), MOST);
    const cow = others.includes(wanted) ? [...Array(MOST).keys()].find((n) => !others.includes(n)) : wanted;
    this.ctx.acceptWebSocket(ours, [String(place)]); // (this way Cloudflare can put a quiet room to sleep)
    ours.serializeAttachment({ place, cow, kart: number(asked.get('kart'), KARTS), name: '', vote: -1, ready: false, racing: false });
    await this.ctx.storage.deleteAlarm();
    ours.send(JSON.stringify({ t: 'you', place, now: Date.now(), race: await this.ctx.storage.get('race') || null, plan: await this.ctx.storage.get('plan') || null }));
    this.tellAll();
    return new Response(null, { status: 101, webSocket: theirs });
  }

  sockets(except) { return this.ctx.getWebSockets().filter((s) => s !== except && s.readyState === WebSocket.OPEN && s.deserializeAttachment()); }
  crew(except) { return this.sockets(except).map((s) => s.deserializeAttachment()).sort((a, b) => a.place - b.place); } // the first one is the host
  send(text, except) { for (const s of this.sockets(except)) try { s.send(text); } catch { /* just left */ } }
  tellAll(except) { this.send(JSON.stringify({ t: 'here', crew: this.crew(except) }), except); }

  async webSocketMessage(socket, text) {
    if (typeof text !== 'string' || text.length > LONGEST) return;
    const now = Date.now(), player = socket.deserializeAttachment();
    if (!player) return;
    const { place } = player;
    // Too many from one player? (Counted in memory: it doesn't matter if a nap forgets it)
    const count = (this.counts ||= {})[place] ||= { since: now, sent: 0 };
    if (now - count.since > 1000) Object.assign(count, { since: now, sent: 0 });
    if (++count.sent > FASTEST) return;

    // Where a kart is: passed straight on to everyone else, with whose it is in front
    if (text[0] === '[') return this.send(`[${place},${text.slice(1)}`, socket);
    let message;
    try { message = JSON.parse(text); } catch { return; }
    if (message?.t === 'ping') socket.send(JSON.stringify({ t: 'pong', sent: Number(message.sent) || 0, now })); // so everyone can agree on the time
    else if (message?.t === 'me') { // a new cow, kart or vote, or back from a race
      const cow = number(message.cow, MOST);
      if (!this.crew(socket).some((p) => p.cow === cow)) player.cow = cow;
      socket.serializeAttachment({ ...player, kart: number(message.kart, KARTS), vote: message.vote === -1 ? -1 : number(message.vote, TRACKS), name: cleanName(message.name), ready: message.ready === true, racing: message.racing === true });
      this.tellAll();
    } else if (message?.t === 'plan') { // the host sets up a race, or a few in a row (see game.js)
      if (this.crew()[0].place !== place) return;
      const p = message.plan, plan = p && {
        count: number(p.count, 17) || 1, level: number(p.level, SPEEDS), race: number(p.race, 16),
        cup: p.cup >= 0 ? number(p.cup, 20) : -1, cpu: number(p.cpu ?? 1, 3), items: number(p.items, 3), set: number(p.set, 2 ** ITEMS), ...Object.fromEntries(['points', 'won', 'wins'].map((list) => [list, Array.from({ length: MOST }, (_, n) => number(p[list]?.[n], 1000))])), stage: p.stage === 'scores' ? 'scores' : 'vote',
      };
      await this.ctx.storage.put('plan', plan || null);
      for (const s of this.sockets()) s.serializeAttachment({ ...s.deserializeAttachment(), vote: -1 });
      this.send(JSON.stringify({ t: 'plan', plan: plan || null }));
      this.tellAll();
    } else if (message?.t === 'start') {
      const crew = this.crew();
      if (crew.length < 2 || crew[0].place !== place || crew.some((p) => p.racing)) return; // only the host, once everyone's back
      const race = { at: now + COUNTDOWN + (INTROS[message.track] || 0), track: number(message.track, TRACKS), level: number(message.level, SPEEDS), players: crew.map(({ place, cow, kart, name }) => ({ place, cow, kart, name })) };
      for (const s of this.sockets()) s.serializeAttachment({ ...s.deserializeAttachment(), ready: false, racing: true });
      await this.ctx.storage.put('race', race);
      this.send(JSON.stringify({ t: 'race', race }));
      this.tellAll();
    }
  }

  async webSocketClose(socket) {
    this.tellAll(socket);
    if (!this.sockets(socket).length) await this.ctx.storage.setAlarm(Date.now() + EMPTY);
  }
  webSocketError(socket) { return this.webSocketClose(socket); }

  async alarm() { if (!this.sockets().length) await this.ctx.storage.deleteAll(); }
}
