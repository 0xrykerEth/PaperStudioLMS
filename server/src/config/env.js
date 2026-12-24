import 'dotenv/config';

// The institute's time zone decides what "today" is (attendance, assignments, tests).
// Some hosts (e.g. Vercel) don't let you set TZ directly, so INSTITUTE_TIMEZONE is applied here at startup.
if (process.env.INSTITUTE_TIMEZONE) process.env.TZ = process.env.INSTITUTE_TIMEZONE;

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} in server/.env (see .env.example)`);
  return value;
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  isProd: process.env.NODE_ENV === 'production',
  // Login cookies are HTTPS-only in production. Set COOKIE_SECURE=false when serving over plain http://
  // (e.g. hosting on your own computer for a local network). Never set it to false on a public website.
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production',
  mongoUri: required('MONGO_URI'),
  jwtSecret: required('JWT_SECRET'),
};

// Everything that changes between institute deployments lives here.
export const branding = {
  name: process.env.INSTITUTE_NAME || 'PaperTree.',
  tagline: process.env.INSTITUTE_TAGLINE || 'Learning portal',
  primaryColor: process.env.PRIMARY_COLOR || '#5947bd',
  accentColor: process.env.ACCENT_COLOR || '#7654dd',
  logoUrl: process.env.LOGO_URL || '',
};
