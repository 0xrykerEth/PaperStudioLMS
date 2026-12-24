import { HttpError } from '../middleware/asyncHandler.js';

// "drive.google.com/x" → "https://drive.google.com/x". Only http(s) web links are allowed.
export function normalizeUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) throw new HttpError(400, 'Paste a link');
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  let parsed;
  try { parsed = new URL(withScheme); } catch { throw new HttpError(400, `"${value}" isn't a valid link`); }
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) {
    throw new HttpError(400, `"${value}" isn't a valid web link`);
  }
  return parsed;
}

// Returns the 11-character video id for any YouTube link (watch, youtu.be, shorts, embed, live), else null.
// Unlisted videos work too; private ones can't be embedded.
export function youtubeId(url) {
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const match = /^\/(embed|shorts|live|v)\/([^/?#]+)/.exec(url.pathname);
      if (match) id = match[2];
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}
