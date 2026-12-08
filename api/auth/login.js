// GET /api/auth/login?next=/wiki/X/  -> Discord sign-in (in local test mode: signs in a fake member)
import crypto from 'node:crypto';
import { cfg, route, redirect, setCookie, safeNext, query, startSession, send } from '../_lib.js';

export default route(async (req, res) => {
  const next = safeNext(query(req).next);
  if (cfg.local) { startSession(res, { id: '0', name: 'LocalTester', avatar: '', member: true }); return redirect(res, next); }
  if (!cfg.clientId) return send(res, 503, { error: 'Discord sign-in is not configured yet (DISCORD_CLIENT_ID).' });
  const state = crypto.randomBytes(18).toString('base64url');
  setCookie(res, 'yw_oauth', JSON.stringify({ state, next }), 600);
  const u = new URL('https://discord.com/oauth2/authorize');
  for (const [k, v] of Object.entries({ client_id: cfg.clientId, response_type: 'code', redirect_uri: `${cfg.site}/api/auth/callback`, scope: 'identify guilds', state, prompt: 'none' })) u.searchParams.set(k, v);
  redirect(res, u.toString());
});
