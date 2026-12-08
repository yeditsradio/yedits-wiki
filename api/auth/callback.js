// GET /api/auth/callback?code&state  <- Discord. Checks Yedits server membership, then starts a 7-day session.
import { cfg, route, redirect, setCookie, cookies, query, startSession, send } from '../_lib.js';

const discord = async (p, token) => {
  const r = await fetch(`https://discord.com/api/v10${p}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw Object.assign(new Error(`Discord ${p} failed (${r.status})`), { status: 502 });
  return r.json();
};

export default route(async (req, res) => {
  const { code, state, error } = query(req);
  let saved = {};
  try { saved = JSON.parse(cookies(req).yw_oauth || '{}'); } catch {}
  setCookie(res, 'yw_oauth', '', 0);
  const back = saved.next || '/';
  if (error) return redirect(res, back); // the person pressed Cancel on Discord
  if (!code || !state || state !== saved.state) return send(res, 400, { error: 'Sign-in expired or was started elsewhere. Try again.' });
  const tr = await fetch('https://discord.com/api/v10/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: `${cfg.site}/api/auth/callback`, client_id: cfg.clientId, client_secret: cfg.clientSecret }),
  });
  if (!tr.ok) return send(res, 502, { error: 'Discord did not accept the sign-in. Try again.' });
  const { access_token } = await tr.json();
  const [me, guilds] = await Promise.all([discord('/users/@me', access_token), discord('/users/@me/guilds', access_token)]);
  // ponytail: membership is checked at sign-in and kept for the 7-day session; someone who leaves the server can edit until it expires
  const member = Boolean(cfg.guildId) && guilds.some((g) => g.id === cfg.guildId);
  startSession(res, { id: me.id, name: me.global_name || me.username, avatar: me.avatar ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=64` : '', member });
  redirect(res, back);
});
