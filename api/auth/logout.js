// GET /api/auth/logout?next=/  -> ends the session
import { route, redirect, setCookie, safeNext, query } from '../_lib.js';
export default route(async (req, res) => { setCookie(res, 'yw_session', '', 0); redirect(res, safeNext(query(req).next)); });
