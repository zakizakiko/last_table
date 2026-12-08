import { getStore } from '@netlify/blobs';

export default async function handler(request) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const reply = (data, status = 200) => Response.json(data, {
    status, headers: { 'Cache-Control': 'no-store' }
  });
  try {
    const { id, x, y } = await request.json();
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id) ||
        !Number.isFinite(x) || !Number.isFinite(y) ||
        Math.hypot((x - .36) * 1374, (y - .39) * 1113.2) > 100) return reply({}, 400);
    const store = getStore({ name: 'last-bords-arrivals', consistency: 'strong' });
    for (let attempt = 0; attempt < 20; attempt++) {
      const entry = await store.getWithMetadata('presence-v1', { type: 'json' });
      const now = Date.now();
      const arrivals = Object.fromEntries(Object.entries(entry?.data ?? {})
        .filter(([, lastSeen]) => now - lastSeen < 45000));
      arrivals[id] = now;
      const condition = entry ? { onlyIfMatch: entry.etag } : { onlyIfNew: true };
      if ((await store.setJSON('presence-v1', arrivals, condition)).modified) {
        return reply({ others: Object.keys(arrivals).length - 1 });
      }
    }
    return reply({}, 503);
  } catch {
    return reply({}, 500);
  }
}
