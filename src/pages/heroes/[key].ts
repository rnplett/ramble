import type { APIRoute } from 'astro';
import { db } from '../../accounts.mjs';

export const GET: APIRoute = ({ params, locals }) => {
  const row = db.prepare(`
    SELECT heroes.bytes FROM heroes JOIN articles ON articles.id = heroes.article
    WHERE heroes.path = ? AND (
      ? OR (json_extract(data,'$.draft') = 0 AND (? OR json_extract(data,'$.private') = 0))
    )
  `).get('/heroes/' + params.key, Number(locals.author), Number(Boolean(locals.rambler)));
  if (!row) return new Response('Not found', {status:404});
  return new Response(new Uint8Array(row.bytes as Uint8Array), {
    headers: {'Content-Type':'image/webp', 'X-Content-Type-Options':'nosniff'},
  });
};
