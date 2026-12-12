import { readManual, removeManual, upsertManual, validManualId } from './store.js';

/** Handles the generic manual-game API. Returns false when this module owns no route. */
export async function handleManualRoutes(req, res, pathname, ctx) {
  const match = pathname.match(/^\/api\/manual(?:\/([^/]+))?$/);
  if (!match || !['GET', 'POST', 'PUT', 'DELETE'].includes(req.method)) return false;
  if (!ctx.requireOwner(req, res)) return true;

  let id = null;
  if (req.method === 'GET' && match[1]) return false;
  if (match[1]) {
    try {
      id = decodeURIComponent(match[1]);
    } catch {
      ctx.fail(res, 400, 'invalid', 'Invalid game id');
      return true;
    }
    if (!validManualId(id)) {
      ctx.fail(res, 400, 'invalid', 'Invalid game id');
      return true;
    }
  }

  if (req.method === 'GET') {
    if (id) return false;
    ctx.json(res, 200, { games: readManual(ctx.dataDir).games });
    return true;
  }
  if ((req.method === 'POST') === Boolean(id)) {
    ctx.fail(res, 400, 'invalid', req.method === 'POST' ? 'Cannot set a game id when creating' : 'Missing or invalid game id');
    return true;
  }

  try {
    if (req.method === 'DELETE') {
      removeManual(ctx.dataDir, id);
      await ctx.refreshManual();
      ctx.json(res, 200, { ok: true });
      return true;
    }

    const body = await ctx.readBody(req);
    const library = ctx.readLibrary ? ctx.readLibrary() : null;
    const result = upsertManual(ctx.dataDir, body, req.method === 'PUT' ? id : null, library);
    await ctx.refreshManual();
    ctx.json(res, 200, { id: result.id });
    return true;
  } catch (e) {
    if (e.code === 'exists') ctx.fail(res, 400, 'exists', e.message);
    else if (e.code === 'notFound') ctx.fail(res, 404, 'notFound', e.message);
    else if (e.code === 'invalid') ctx.fail(res, 400, 'invalid', e.message);
    else throw e;
    return true;
  }
}
