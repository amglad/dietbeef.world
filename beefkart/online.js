// Racing other people: this device's end of the line to the relay (see the relay folder).
// The relay only passes messages on. What they mean is up to game.js.
export const RELAY = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:8790' : 'https://beefkart-relay.amglad.workers.dev'; // (it runs in Mitch's Cloudflare account)

// For trying out a bad connection: ?lag=100 on the page's address makes every message
// from this device take that many milliseconds longer
const lag = Math.min(2000, Number(new URLSearchParams(location.search).get('lag')) || 0);

export const newRoom = async () => {
  const answer = await fetch(`${RELAY}/new`, { method: 'POST' });
  if (!answer.ok) throw new Error(`The relay said ${answer.status}`);
  return (await answer.json()).code;
};

// on: { here(places), race(race), kart(place, state), refused(why), line(up) }
export const join = (code, on) => {
  const key = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(16).padStart(2, '0')).join(''); // so a dropped connection gets its own place back
  let socket = null, over = false, tries = 0, pinging = 0, trips = [], ahead = 0;
  const room = {
    code, place: null, ping: null, sent: 0,
    now: () => performance.now() + ahead, // the relay's clock
    send: (state) => { room.sent++; say(JSON.stringify(state)); },
    start: () => say('{"t":"start"}'),
    leave: () => { over = true; clearTimeout(pinging); socket?.close(); },
  };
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
    const line = socket = new WebSocket(`${RELAY.replace(/^http/, 'ws')}/room/${code}?key=${key}`);
    line.onmessage = ({ data }) => {
      if (line !== socket || over) return;
      const m = JSON.parse(data);
      if (Array.isArray(m)) return on.kart(m[0], m.slice(1));
      if (m.t === 'pong') pong(m);
      else if (m.t === 'here') on.here(m.places);
      else if (m.t === 'race') on.race(m.race);
      else if (m.t === 'no') { over = true; on.refused(m.why); }
      else if (m.t === 'you') {
        tries = 0; room.place = m.place;
        if (!trips.length) ahead = m.now - performance.now(); // near enough until the first ping is back
        clearTimeout(pinging); ping(6); on.line(true);
      }
    };
    line.onclose = () => {
      if (line !== socket || over) return;
      clearTimeout(pinging); on.line(false);
      if (++tries > 12) { over = true; on.refused('lost'); } else setTimeout(connect, Math.min(4000, 250 * 2 ** (tries - 1)));
    };
  };
  connect();
  return room;
};
