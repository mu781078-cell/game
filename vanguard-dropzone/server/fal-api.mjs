const MODEL_ID = 'meshy/v7.1/text-to-3d';
const MAX_BODY = 12_000;

function send(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > MAX_BODY) throw new Error('Request body is too large.');
  }
  return raw ? JSON.parse(raw) : {};
}

export async function handleFalApi(req, res, pathname) {
  if (!pathname.startsWith('/api/fal/')) return false;
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Allow': 'GET, POST, OPTIONS' });
    res.end();
    return true;
  }

  if (!process.env.FAL_KEY) {
    send(res, 503, { error: 'FAL_KEY is not configured on this computer. Add it to the project .env file and restart the server.' });
    return true;
  }
  try {
    const { fal } = await import('@fal-ai/client');
    fal.config({ credentials: process.env.FAL_KEY });
    if (pathname === '/api/fal/character' && req.method === 'POST') {
      const body = await readJson(req);
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt || prompt.length > 600) {
        send(res, 400, { error: 'A character prompt between 1 and 600 characters is required.' });
        return true;
      }
      const input = {
        prompt,
        mode: 'full',
        model_type: 'standard',
        topology: 'quad',
        target_polycount: 30000,
        should_remesh: true,
        symmetry_mode: 'auto',
        enable_pbr: true,
        pose_mode: 'a-pose',
        enable_prompt_expansion: true,
        enable_rigging: true,
        rigging_height_meters: 1.7,
        skeleton_template: 'mixamo',
        include_fingers: true,
        enable_animation: false,
        enable_safety_checker: true
      };
      const queued = await fal.queue.submit(MODEL_ID, { input });
      send(res, 202, { model: MODEL_ID, requestId: queued.request_id, status: 'IN_QUEUE' });
      return true;
    }

    const statusMatch = pathname.match(/^\/api\/fal\/character\/([a-zA-Z0-9-]+)\/status$/);
    if (statusMatch && req.method === 'GET') {
      const status = await fal.queue.status(MODEL_ID, { requestId: statusMatch[1], logs: false });
      send(res, 200, { status: status.status, requestId: statusMatch[1] });
      return true;
    }

    const resultMatch = pathname.match(/^\/api\/fal\/character\/([a-zA-Z0-9-]+)\/result$/);
    if (resultMatch && req.method === 'GET') {
      const result = await fal.queue.result(MODEL_ID, { requestId: resultMatch[1] });
      send(res, 200, { requestId: result.requestId, data: result.data });
      return true;
    }

    send(res, 404, { error: 'Unknown fal API route.' });
    return true;
  } catch (error) {
    const message = String(error?.message || 'fal request failed').slice(0, 500);
    send(res, 502, { error: message });
    return true;
  }
}
