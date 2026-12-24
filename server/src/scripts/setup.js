// Start a real institute from an empty database: wipes ALL data and creates only the principal's account.
// The principal then adds teachers, classes & sections, subjects, students and the routine from the app.
//
// Interactive:      npm run setup
// Non-interactive:  npm run setup -- --name "Dr. Kavita Rao" --email principal@school.com --password "long-password" --yes
import readline from 'node:readline';
import mongoose from 'mongoose';
import { env, branding } from '../config/env.js';
import { connectDB } from '../config/db.js';
import { Setting, User } from '../models/index.js';
import { DEFAULT_ROUTINE_SETTINGS } from '../services/routine.js';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let hideInput = false;
rl._writeToOutput = function write(text) { // hide typed characters while asking for the password
  if (hideInput && !text.includes('\n')) rl.output.write('*'.repeat(text.length ? 1 : 0)); else rl.output.write(text);
};
const ask = (question, { hidden = false } = {}) => new Promise((resolve) => {
  hideInput = false;
  rl.question(question, (answer) => { hideInput = false; resolve(answer.trim()); });
  hideInput = hidden;
});

async function askUntil(question, valid, message, options) {
  for (;;) {
    const answer = await ask(question, options);
    if (valid(answer)) return answer;
    console.log(`  ${message}`);
  }
}

try {
  await connectDB();
  const dbName = mongoose.connection.name;
  const counts = await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).estimatedDocumentCount()));
  const total = counts.reduce((a, b) => a + b, 0);

  console.log(`\nSetting up "${branding.name}" in database "${dbName}".`);
  if (total > 0) {
    console.log(`\n⚠️  This database already has ${total} records (demo or real data). Setup DELETES ALL OF IT.`);
    const ok = args.includes('--yes') || (await ask(`   Type the database name (${dbName}) to continue: `)) === dbName;
    if (!ok) { console.log('Cancelled. Nothing was changed.'); process.exit(0); }
  }

  const name = flag('name') || await askUntil('\nPrincipal\'s full name: ', (v) => v.length > 1, 'Please enter a name.');
  const email = (flag('email') || await askUntil('Principal\'s email (used to log in): ', (v) => EMAIL.test(v), 'Please enter a valid email.')).toLowerCase();
  let password = flag('password');
  while (!password || password.length < 8) {
    if (password) console.log('  Password must be at least 8 characters.');
    password = await ask('Password (at least 8 characters): ', { hidden: true });
    console.log('');
    if (password.length >= 8 && !flag('password')) {
      const again = await ask('Type the password again: ', { hidden: true });
      console.log('');
      if (again !== password) { console.log('  The passwords did not match.'); password = ''; }
    }
  }
  if (!EMAIL.test(email)) throw new Error('Invalid email');

  console.log('\nClearing the database…');
  await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).deleteMany({})));
  await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).syncIndexes()));
  await Setting.create({ key: 'routine', value: DEFAULT_ROUTINE_SETTINGS });
  await User.create({ name, email, role: 'principal', passwordHash: await User.hashPassword(password) });

  console.log(`\n✅ Done. "${dbName}" is empty except for the principal's account.`);
  console.log(`   Log in as ${email} and set up, in this order:`);
  console.log('   1. Classes & subjects   2. Teachers   3. Students   4. Routine (period timings first)');
  if (env.isProd) console.log('\n   Remember: NODE_ENV=production, so this was your live database.');
} catch (err) {
  console.error('\n❌ Setup failed:', err.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect().catch(() => {});
}
