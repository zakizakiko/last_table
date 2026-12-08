import { getStore } from '@netlify/blobs';

export default async function handler(request) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const reply = (data, status = 200) => Response.json(data, {
    status, headers: { 'Cache-Control': 'no-store' }
  });
  try {
    const raw = await request.text();
    if (raw.length > 1024) return reply({}, 400);
    const { id, score, nickname } = JSON.parse(raw);
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) ||
        JSON.stringify(score) !== JSON.stringify(['13','4','S','W','1'])) return reply({}, 400);
    const name = typeof nickname === 'string' ? nickname.trim() : '';
    if (nickname !== undefined && (!name || [...name].length > 24 || /[\x00-\x1f\x7f]/.test(name))) return reply({}, 400);
    const store = getStore({ name: 'last-bords-members', consistency: 'strong' });
    for (let attempt = 0; attempt < 20; attempt++) {
      const entry = await store.getWithMetadata('registry', { type: 'json' });
      const registry = entry?.data ?? { next: 300001, members: {} };
      const member = registry.members[id];
      if (member && !name) return reply(member);
      if (!member && name) return reply({}, 409);
      const updated = member ? { ...member, nickname: name } : { number: registry.next++ };
      registry.members[id] = updated;
      const condition = entry ? { onlyIfMatch: entry.etag } : { onlyIfNew: true };
      if ((await store.setJSON('registry', registry, condition)).modified) return reply(updated);
    }
    return reply({}, 503);
  } catch {
    return reply({}, 500);
  }
}
