import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

// Atlas "mongodb+srv://" addresses need an SRV DNS lookup. On many Windows setups Node's resolver
// can't do that through the router's DNS (querySrv ECONNREFUSED), so use public DNS servers instead.
// Override with DNS_SERVERS=1.1.1.1,8.8.8.8 in .env, or DNS_SERVERS=system to keep the default.
// By default this only kicks in on Windows (where the problem happens); cloud servers keep their own DNS.
function configureDns() {
  if (!env.mongoUri.startsWith('mongodb+srv://')) return;
  const setting = (process.env.DNS_SERVERS || (process.platform === 'win32' ? '8.8.8.8,1.1.1.1' : 'system')).trim();
  if (setting === 'system') return;
  dns.setServers(setting.split(',').map((s) => s.trim()).filter(Boolean));
}

// Connects once and reuses the connection. Safe to call on every request: on serverless hosts
// (Vercel) a warm instance reuses its connection, and a failed attempt is retried on the next call.
let connecting = null;

export function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose.connection);
  if (!connecting) {
    configureDns();
    mongoose.set('strictQuery', true);
    connecting = mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 })
      .then((m) => { console.log(`MongoDB connected: ${m.connection.name}`); return m.connection; })
      .catch((err) => { connecting = null; throw err; });
  }
  return connecting;
}

// Plain-language hint for the most common connection problems
export function explainDbError(err) {
  const msg = err?.message || '';
  if (/querySrv|ENOTFOUND|ECONNREFUSED/.test(msg)) return 'DNS problem: check MONGO_URI, or set DNS_SERVERS=system (or another DNS server).';
  if (/whitelist|Server selection timed out|ReplicaSetNoPrimary/i.test(msg)) return 'Atlas is probably blocking this server: Atlas → Security → Network Access.';
  if (/auth|bad auth|Authentication failed/i.test(msg)) return 'Wrong database username or password in MONGO_URI (Atlas → Database Access).';
  return '';
}
