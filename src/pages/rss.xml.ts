import { published } from '../journal';
import type { APIRoute } from 'astro';

const escapeXML = (value: string) =>
  value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export const GET: APIRoute = async ({ site }) => {
  const items = (await published()).map(({ id, data }) => {
    const url = escapeXML(new URL('/posts/' + id + '/', site).href);
    return `<item><title>${escapeXML(data.title)}</title>
      <link>${url}</link><guid>${url}</guid>
      <description>${escapeXML(data.description)}</description>
      <pubDate>${data.date.toUTCString()}</pubDate></item>`;
  });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><title>Roland’s Ramble</title>
    <link>${site}</link><description>Latest posts from Roland’s Ramble</description>
    ${items.join('')}</channel></rss>`, { headers: {'Content-Type':'application/rss+xml'} });
};
