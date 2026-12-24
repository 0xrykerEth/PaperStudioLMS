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

export async function connectDB() {
  configureDns();
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}
