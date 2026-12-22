import { getCollection } from 'astro:content';
import { db } from "./accounts.mjs";
import MarkdownIt from "markdown-it";

const markdown = new MarkdownIt({ html:false });
export const renderBody = (text: string) => markdown.render(text);

type Article = {
  id: string;
  revision: number;
  body: string;
  data: { title:string; description:string; topic:string; date:Date;
          image:string; private:boolean; draft:boolean };
};

export async function articles() {
  const posts = new Map<string, Article>();
  for (const {id, data, body} of await getCollection('posts')) {
    posts.set(id, {id, data, body:body ?? '', revision:0});
  }
  for (const row of db.prepare('SELECT * FROM articles').all()) {
    const data = JSON.parse(String(row.data));
    data.date = new Date(data.date);
    const id = String(row.id);
    posts.set(id, {id, data, revision:Number(row.revision), body:String(row.body)});
  }
  return [...posts.values()].sort((a,b) => b.data.date.getTime() - a.data.date.getTime());
}

export function save(post: Article, upload?: Buffer) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const saved = writePost(post);
    if (saved && upload) {
      db.prepare('INSERT OR REPLACE INTO heroes VALUES (?,?,?)')
        .run(post.id, post.data.image, upload);
    } else if (saved) {
      db.prepare('DELETE FROM heroes WHERE article=? AND path<>?').run(post.id,post.data.image);
    }
    db.exec('COMMIT');
    return saved;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function writePost({id, revision, data, body}: Article) {
  const json = JSON.stringify(data);
  const result = revision === 0
    ? db.prepare('INSERT OR IGNORE INTO articles VALUES (?,1,?,?)').run(id,json,body)
    : db.prepare('UPDATE articles SET revision=revision+1,data=?,body=? WHERE id=? AND revision=?')
        .run(json,body,id,revision);
  return result.changes === 1;
}

export async function published(rambler?: string) {
  return (await articles()).filter(({data}) => !data.draft && (!data.private || rambler));
}

export const formatDate = (date: Date) =>
  date.toLocaleDateString('en-CA', { dateStyle: 'long', timeZone: 'UTC' });
