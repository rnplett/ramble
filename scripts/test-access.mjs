import sharp from 'sharp';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';

const dir = mkdtempSync(tmpdir()+'/ramble-test-');
const env = {...process.env, RAMBLE_DATA:dir, HOST:'127.0.0.1', PORT:'18437'};
const origin = 'http://127.0.0.1:18437';
const start = () => spawn(process.execPath,['dist/server/entry.mjs'],{env,stdio:'inherit'});
let server = start();
const manage = action => execFileSync(process.execPath,['scripts/rambler.mjs',action,'tester'],{env,encoding:'utf8'}).trim().split(' ').at(-1);
const request = (path,cookie='',body) => fetch(origin+path,{
  headers:{cookie,origin}, redirect:'manual', method:body?'POST':'GET',body
});
const signIn = password => request('/login/','',new URLSearchParams({name:'tester',password}));
async function ready(){
  for(let i=0;i<60;i++){
    if(server.exitCode!==null) throw Error('Server stopped');
    if(await request('/').catch(()=>null)) break;
    await pause(100);
  }
}
try {
  await ready();
  const password = manage('add');
  const hidden = /postcard exchange|A thermos for two|A map made of sound/i;
  for(const path of ['/','/archive/','/posts/the-long-way-home/','/rss.xml','/login/']){
    const response=await request(path);
    assert.equal(response.status,200,path);
    assert.doesNotMatch(await response.text(),hidden);
  }
  const paths=['/posts/postcard/','/posts/thermos/','/posts/sound-map/'];
  for(const path of paths) assert.equal((await request(path)).status,404,path);
  assert.equal((await signIn('wrong')).status,401);
  async function session(password){
    const response=await signIn(password);
    assert.equal(response.status,303);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const cookie=await session(password);
  const admin = '/admin/';
  const signup = '/signup/';
  const candidate = {name:'guest',email:'guest@example.com',note:'Hello <b>reader</b>',
    password:'correct sample password',confirm:'correct sample password',role:'admin'};
  const apply = fields => request(signup,'',new URLSearchParams({...candidate,...fields}));
  const check = () => request('/login/','',new URLSearchParams(candidate));
  const decide = (fields,session=cookie) => request(admin,session,new URLSearchParams(fields));
  assert.equal((await request(signup)).status,200);
  assert.equal((await request(admin)).status,403);
  assert.equal((await request(admin,cookie)).status,403);
  assert.equal((await apply({confirm:'mismatch'})).status,400);
  assert.equal((await apply({name:'TESTER'})).status,409);
  assert.equal((await apply({})).status,303);
  assert.equal((await apply({})).status,409);
  const pending=await check();
  assert.equal(pending.headers.get('location'),'/signup/?pending=1');
  assert.equal(pending.headers.get('set-cookie'),null);
  manage('promote');
  assert.equal((await request(admin,cookie)).status,403);
  manage('admin');
  const review=async()=> {
    const page=await (await request(admin,cookie)).text();
    assert.match(page,/guest@example.com/);
    assert.doesNotMatch(page,/correct sample password|<b>reader/);
    return page.match(/name="id" value="([^"]+)"/)[1];
  };
  const oldId=await review();
  assert.equal((await decide({id:oldId,action:'decline'})).status,303);
  assert.equal((await check()).status,401);
  assert.equal((await apply({})).status,303);
  assert.equal((await decide({id:oldId,action:'approve'})).status,409);
  const id=await review();
  assert.equal((await decide({id,action:'approve',role:'admin'})).status,303);
  assert.doesNotMatch(await (await request(admin,cookie)).text(),/guest@example.com/);
  const guest=(await check()).headers.get('set-cookie').split(';')[0];
  assert.equal((await request(paths[0],guest)).status,200);
  assert.equal((await request('/author/',guest)).status,403);
  const change={action:'role',name:'guest',previous:'rambler',role:'admin'};
  assert.equal((await decide(change,guest)).status,403);
  assert.equal((await decide({...change,name:'tester',previous:'admin',role:'rambler'})).status,409);
  assert.equal((await decide({...change,role:'author'})).status,303);
  assert.equal((await request('/author/',guest)).status,200);
  assert.equal((await request(admin,guest)).status,403);
  assert.equal((await decide(change)).status,409);
  assert.equal((await decide({...change,previous:'author'})).status,303);
  assert.equal((await request(admin,guest)).status,200);
  assert.equal((await request('/author/',guest)).status,200);
  assert.equal((await decide({...change,previous:'admin',role:'rambler'})).status,303);
  assert.equal((await request(admin,guest)).status,403);
  assert.equal((await request('/author/',guest)).status,403);
  assert.equal((await decide(change)).status,303);
  manage('demote');
  for(const path of [...paths,'/','/archive/']){
    const response=await request(path,cookie);
    assert.equal(response.status,200,path);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.match(await response.text(),hidden,path);
  }
  assert.match(await (await request('/archive/',cookie)).text(),/The long way home/);
  assert.doesNotMatch(await (await request('/rss.xml',cookie)).text(),hidden);
  const edit = '/author/edit/';
  const form = {title:'Test story',description:'A sample',topic:'News',date:'2026-12-15',
    image:'/road.svg',visibility:'draft',body:'**Testing** <script>example</script>',revision:'0',action:'save'};
  const submit = (id,fields={}) => request(edit+(id?'?id='+id:''),cookie,new URLSearchParams({...form,...fields}));
  assert.equal((await request('/author/')).status,403);
  assert.equal((await request(edit,cookie)).status,403);
  assert.equal((await submit('')).status,403);
  manage('promote');
  assert.match(await (await request('/author/',cookie)).text(),hidden);
  assert.match(await (await request(edit+'?id=postcard',cookie)).text(),/Choose a place/);
  assert.match(await (await request('/posts/the-long-way-home/')).text(),/A different view/);
  const preview = await (await submit('',{action:'preview'})).text();
  assert.match(preview,/<strong>Testing/);
  assert.doesNotMatch(preview,/<script>example/);
  const jpeg = await sharp({create:{width:1400,height:900,channels:3,background:'navy'}}).jpeg().toBuffer();
  const hero = 'data:image/jpeg;base64,'+jpeg.toString('base64');
  assert.equal((await submit('',{hero:'invalid'})).status,400);
  assert.equal((await submit('',{hero})).status,303);
  const editHtml = await (await request(edit+'?id=test-story',cookie)).text();
  const path = editHtml.match(/\/heroes\/[a-f0-9-]+\.webp/)[0];
  const uploaded = await request(path,cookie);
  assert.equal(uploaded.status,200);
  const info = await sharp(Buffer.from(await uploaded.arrayBuffer())).metadata();
  assert.deepEqual([info.width,info.height,info.format],[1400,900,'webp']);
  assert.equal((await request(path)).status,404);
  manage('demote');
  assert.equal((await request(path,cookie)).status,404);
  manage('promote');
  assert.equal((await request('/posts/test-story/',cookie)).status,404);
  assert.match(await (await request('/author/',cookie)).text(),/Test story/);
  assert.equal((await submit('test-story',{revision:'1',visibility:'private',image:path})).status,303);
  assert.equal((await submit('test-story',{revision:'1',visibility:'public'})).status,409);
  assert.equal((await request('/posts/test-story/')).status,404);
  assert.equal((await request('/posts/test-story/',cookie)).status,200);
  manage('demote');
  assert.equal((await request(path,cookie)).status,200);
  assert.equal((await request(path)).status,404);
  manage('promote');
  assert.doesNotMatch(await (await request('/rss.xml')).text(),/Test story/);
  assert.equal((await submit('test-story',{revision:'2',visibility:'public',image:path,title:'Changed title'})).status,303);
  assert.equal((await submit('thermos',{title:'Updated tea',visibility:'private'})).status,303);
  server.kill();
  await once(server,'exit');
  server=start();
  await ready();
  assert.match(await (await request('/posts/test-story/')).text(),/Changed title/);
  assert.equal((await request(path)).status,200);
  assert.equal((await submit('test-story',{revision:'3',visibility:'public',title:'Changed title'})).status,303);
  assert.equal((await request(path)).status,404);
  assert.match(await (await request('/rss.xml')).text(),/Changed title/);
  assert.match(await (await request('/posts/thermos/',cookie)).text(),/Updated tea/);
  manage('demote');
  assert.equal((await submit('thermos')).status,403);
  assert.equal((await request('/author/',cookie)).status,403);
  assert.equal((await request('/logout/',cookie,new URLSearchParams())).status,303);
  assert.equal((await request(paths[0],cookie)).status,404);
  const second=await session(password);
  const nextPassword=manage('reset');
  assert.equal((await request(paths[0],second)).status,404);
  const third=await session(nextPassword);
  manage('remove');
  assert.equal((await request(paths[0],third)).status,404);
  console.log('Access checks passed');
} finally {
  if(server.exitCode===null && server.kill()) await once(server,'exit');
  rmSync(dir,{recursive:true,force:true});
}
