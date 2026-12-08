import { createHash, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

const hash = value => createHash('sha256').update(value).digest();
const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);

export default async function handler(request) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'"
  };
  const password = process.env.LAST_BORDS_ADMIN_PASSWORD;
  if (!password || password.length < 20) return new Response('Not found', { status: 404, headers });
  if (request.method !== 'GET') return new Response(null, { status: 405, headers });
  const authorization = request.headers.get('authorization') || '';
  const credentials = authorization.startsWith('Basic ')
    ? Buffer.from(authorization.slice(6), 'base64').toString('utf8') : '';
  if (!timingSafeEqual(hash(credentials), hash('admin:' + password))) {
    return new Response('管理者ログインが必要です。', {
      status: 401, headers: {...headers, 'WWW-Authenticate': 'Basic realm="Last Bords Admin", charset="UTF-8"'}
    });
  }
  try {
    const store = getStore({name:'last-bords-members', consistency:'strong'});
    const registry = await store.get('registry', {type:'json'});
    const members = Object.values(registry?.members ?? {}).sort((a,b) => a.number-b.number);
    const rows = members.map((member, index) =>
      '<tr><td>' + (index+1) + '</td><td>' + escape(member.nickname || '未登録') + '</td><td>' + escape(member.number) + '</td></tr>').join('');
    return new Response('<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>クリアランキング</title><style>body{font:16px system-ui;margin:24px;color:#202d27}table{border-collapse:collapse}td,th{padding:8px;border:1px solid #b8c1bb;overflow-wrap:anywhere}</style><h1>クリアランキング</h1><p>クリア人数 ' + members.length + ' 人</p><table><thead><tr><th>順位</th><th>ニックネーム</th><th>会員番号</th></tr></thead><tbody>' + rows + '</tbody></table></html>', {
      headers: {...headers, 'Content-Type': 'text/html; charset=utf-8'}
    });
  } catch {
    return new Response('ランキングを読み込めませんでした。', {status:503, headers});
  }
}
