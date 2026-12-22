import type { APIRoute } from 'astro';
import { logout } from '../accounts.mjs';

export const POST: APIRoute = ({ request, cookies, redirect, url }) => {
  if (request.headers.get('origin') !== url.origin)
    return new Response('Invalid origin', { status:403 });
  logout(cookies.get('ramble_session')?.value);
  cookies.delete('ramble_session', { path:'/' });
  return redirect('/',303);
};
