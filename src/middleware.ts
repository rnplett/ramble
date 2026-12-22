import { defineMiddleware } from 'astro:middleware';
import { member, roleOf } from './accounts.mjs';

export const onRequest = defineMiddleware(async (context, next) => {
  context.locals.rambler = member(context.cookies.get('ramble_session')?.value);
  const role = roleOf(context.locals.rambler);
  context.locals.admin = role === 'admin';
  context.locals.author = context.locals.admin || role === 'author';
  const response = await next();
  response.headers.set('Cache-Control','private, no-store');
  return response;
});
