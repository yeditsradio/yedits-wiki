// GET /api/me -> who is signed in, and whether they can save
import { cfg, route, send, user, canSave } from './_lib.js';
export default route(async (req, res) => {
  const u = user(req);
  send(res, 200, { signedIn: Boolean(u), name: u?.name || '', avatar: u?.avatar || '', member: Boolean(u?.member), invite: cfg.invite, saving: canSave(), local: cfg.local });
});
