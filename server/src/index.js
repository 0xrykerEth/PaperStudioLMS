import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { connectDB, explainDbError } from './config/db.js';
import authRoutes from './routes/auth.js';
import configRoutes from './routes/config.js';
import studentRoutes from './routes/students.js';
import principalRoutes from './routes/principal/index.js';
import teacherRoutes from './routes/teacher.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/config', configRoutes); // branding only: works even if the database is down

// Every other API route needs the database: connect on first use, reuse afterwards.
app.use('/api', async (_req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('❌ Could not connect to MongoDB:', err.message, explainDbError(err));
    res.status(503).json({ error: 'The database is unavailable right now. Please try again in a moment.' });
  }
});
app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/principal', principalRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// In production one server serves both the API and the built React app,
// so each institute is a single deployment.
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (env.isProd && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (err.code === 11000) err = Object.assign(new Error('That already exists (duplicate entry)'), { status: 409 });
  const status = err.status || (err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500);
  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : err.message });
});

// Vercel runs the exported app as a function (it sets VERCEL=1). Everywhere else
// (npm run dev, npm start, Render, your own computer) we start a normal server.
export default app;

if (!process.env.VERCEL) {
  try {
    await connectDB();
  } catch (err) {
    console.error('\n❌ Could not connect to MongoDB:', err.message);
    const hint = explainDbError(err);
    if (hint) console.error(`   ${hint}`);
    console.error('   The API will keep retrying on each request. Fix the problem, then reload the page.\n');
  }
  app.listen(env.port, () => {
    console.log(`Running on http://localhost:${env.port}`);
    if (env.isProd && !fs.existsSync(clientDist)) console.log('⚠️  client/dist not found: run "npm run build" first, or use "npm run serve".');
  });
}
