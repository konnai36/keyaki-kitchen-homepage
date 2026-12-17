import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{isBusinessPath} from '../ops/pages-router.mjs';
test('route business prefixes and exact paths',()=>{
  for(const p of ['/reserve','/reserve/','/reserve/auth/line/callback','/pos','/pos/','/account','/account/','/ohsho','/ohsho123'])assert.ok(isBusinessPath(p),p);
  for(const p of ['/','/assets/a.jpg','/data/history.json','/staff/','/reservation','/position'])assert.ok(!isBusinessPath(p),p);
});
test('business request unchanged; Pages proxy strips cookies and preserves query',async(t)=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async(...args)=>{calls.push(args);return new Response('ok',{headers:{'Set-Cookie':'unwanted=1'}})});
  const req=new Request('https://kitchen.keyakigaoka.jp/reserve/auth/line/callback?code=example',{headers:{Cookie:'session=example'}});
  await worker.fetch(req);assert.equal(calls[0][0],req);
  const post=new Request('https://kitchen.keyakigaoka.jp/pos/',{method:'POST',body:'test'});
  await worker.fetch(post);assert.equal(calls[1][0],post);
  const result=await worker.fetch(new Request('https://kitchen.keyakigaoka.jp/assets/image.jpg?v=2',{headers:{Cookie:'session=example',Authorization:'test',Accept:'image/*'}}));
  assert.equal(calls[2][0],'https://keyaki-kitchen-homepage.pages.dev/assets/image.jpg?v=2');
  assert.equal(calls[2][1].headers.get('cookie'),null);
  assert.equal(calls[2][1].headers.get('authorization'),null);
  assert.equal(calls[2][1].headers.get('accept'),'image/*');
  assert.equal(result.headers.get('x-keyaki-source'),'cloudflare-pages');
  assert.equal(result.headers.get('set-cookie'),null);
  assert.equal((await worker.fetch(new Request('https://kitchen.keyakigaoka.jp/',{method:'POST',body:'x'}))).status,405);
});
