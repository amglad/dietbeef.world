// Racing other people: this device's end of the line to the relay (see the relay folder).
// The relay only passes messages on. What they mean is up to game.js.
export const RELAY = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:8790' : 'https://beefkart-relay.amglad.workers.dev'; // (it runs in Mitch's Cloudflare account)

export const KEYPAD = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // what room codes are made of (the same as in relay.js)

// For trying out a bad connection: ?lag=100 on the page's address makes every message
// from this device take that many milliseconds longer
const lag = Math.min(2000, Number(new URLSearchParams(location.search).get('lag')) || 0);

export const newRoom = async () => {
  const answer = await fetch(`${RELAY}/new`, { method: 'POST' });
  if (!answer.ok) throw new Error(`The relay said ${answer.status}`);
  return (await answer.json()).code;
};

// Your cow and kart are numbers, their places in the game's lists. What comes back:
// on: { crew(list), plan(plan), race(race), kart(place, karts), over(why) }
export const join = (code, { cow, kart, name }, on) => {
  const key = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(16).padStart(2, '0')).join(''); // so a dropped connection gets its own place back
  let socket = null, over = false, tries = 0, pinging = 0, retry = 0, trips = [], ahead = 0, raced = 0;
  const mine = { t: 'me', cow, kart, name, vote: -1, ready: false, racing: false };
  const room = {
    code, place: null, ping: null, up: false, // up: the connection is working right now
    now: () => performance.now() + ahead, // the relay's clock
    send: (state) => say(JSON.stringify(state)),
    look: (cow, kart) => { Object.assign(mine, { cow, kart }); say(JSON.stringify(mine)); },
    back: () => { mine.racing = false; say(JSON.stringify(mine)); }, // in the room again after a race
    name: (name) => { mine.name = name; say(JSON.stringify(mine)); },
    ready: (ready) => { mine.ready = ready; say(JSON.stringify(mine)); },
    vote: (vote) => { mine.vote = vote; say(JSON.stringify(mine)); },
    plan: (plan) => say(JSON.stringify({ t: 'plan', plan })), // these two only work for the host
    start: (track, level) => say(JSON.stringify({ t: 'start', track, level })),
    leave: () => { over = true; clearTimeout(pinging); clearTimeout(retry); socket?.close(); },
  };
  const race = (it) => { if (!it || it.at === raced || room.now() > it.at) return; raced = it.at; mine.racing = true; mine.ready = false; on.race(it); };
  const say = (text) => {
    const line = socket, go = () => { if (line?.readyState === WebSocket.OPEN) line.send(text); };
    if (lag) setTimeout(go, lag); else go();
  };
  // Agreeing on the time: ask the relay for its own, and take off half the trip there and
  // back. The quickest of the last few trips is the most exact
  const ping = (left) => { say(JSON.stringify({ t: 'ping', sent: performance.now() })); pinging = setTimeout(ping, left > 0 ? 200 : 2000, left - 1); };
  const pong = ({ sent, now }) => {
    const back = performance.now(), trip = back - sent;
    trips = [...trips, { trip, ahead: now - (sent + back) / 2 }].slice(-12);
    const best = trips.reduce((a, b) => (b.trip < a.trip ? b : a));
    ahead = best.ahead; room.ping = trip;
  };
  const connect = () => {
    const line = socket = new WebSocket(`${RELAY.replace(/^http/, 'ws')}/room/${code}?key=${key}&cow=${mine.cow}&kart=${mine.kart}`);
    line.onmessage = ({ data }) => {
      if (line !== socket || over) return;
      const m = JSON.parse(data);
      if (Array.isArray(m)) return on.kart(m[0], m.slice(1));
      if (m.t === 'pong') pong(m);
      else if (m.t === 'here') { if (m.crew) on.crew(m.crew); else { room.leave(); on.over('old'); } } // (a relay older than this page)
      else if (m.t === 'plan') { mine.vote = -1; on.plan(m.plan); }
      else if (m.t === 'race') race(m.race);
      else if (m.t === 'no') { over = true; on.over(m.why); }
      else if (m.t === 'you') {
        tries = 0; room.place = m.place;
        if (!trips.length) ahead = m.now - performance.now(); // near enough until the first ping is back
        room.up = true;
        clearTimeout(pinging); ping(6); say(JSON.stringify(mine)); on.plan(m.plan); race(m.race);
      }
    };
    line.onclose = () => {
      if (line !== socket || over) return;
      clearTimeout(pinging); room.up = false;
      if (++tries > 12) { over = true; on.over('lost'); } else retry = setTimeout(connect, Math.min(4000, 250 * 2 ** (tries - 1)));
    };
  };
  connect();
  return room;
};
