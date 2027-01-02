// What the reviews and the time trial leaderboard have in common: who the owner is, and not
// letting one person (or a flood of them) send too much.
import { DurableObject } from 'cloudflare:workers';

// A fingerprint (SHA-256) of the owner's key. The key can't be worked out from it, so it's safe
// for anyone to see. For a new key, put the new key's fingerprint here.
const OWNER = '24deaa775413da06927d66f6e9f0022199e1ed294491bee23a4496f6f24da23b';
const HOUR = 3600e3;

const fingerprint = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
  .map((byte) => byte.toString(16).padStart(2, '0')).join('');

export const isOwner = async (request) => await fingerprint((request.headers.get('Authorization') || '').replace(/^Bearer /, '')) === OWNER;

// Who it's from, only to count them. (One home's IPv6 addresses all start with the same four parts)
export const sender = (request) => {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
};

// A small database that only takes so much an hour
export class Limited extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // Who sent something in the last hour. Scrambled addresses, forgotten after that
    this.sql.exec('CREATE TABLE IF NOT EXISTS recent (who TEXT, at INTEGER)');
  }

  // Counts one more from this address, or says there have been too many: from one person, or from everyone
  async tooMany(address, each, all) {
    let salt = await this.ctx.storage.get('salt');
    if (!salt) await this.ctx.storage.put('salt', salt = crypto.randomUUID());
    const who = await fingerprint(salt + address), now = Date.now();
    const count = (where, ...values) => this.sql.exec(`SELECT COUNT(*) AS n FROM recent WHERE at > ? ${where}`, now - HOUR, ...values).one().n;
    if (count('') >= all || count('AND who = ?', who) >= each) return true;
    this.sql.exec('INSERT INTO recent VALUES (?, ?)', who, now);
    if (!await this.ctx.storage.getAlarm()) await this.ctx.storage.setAlarm(now + HOUR);
    return false;
  }

  async alarm() {
    this.sql.exec('DELETE FROM recent WHERE at <= ?', Date.now() - HOUR);
    if (this.sql.exec('SELECT COUNT(*) AS n FROM recent').one().n) await this.ctx.storage.setAlarm(Date.now() + HOUR);
  }
}
