const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.join(__dirname,'..');
function build(mode,extra={}){
  execFileSync(process.execPath,['scripts/build-static.cjs'],{cwd:root,env:{...process.env,SITE_MODE:mode,...extra}});
  return fs.readFileSync(path.join(root,'dist/index.html'),'utf8');
}
test('static preview and production outputs',()=>{
  let html=build('preview');
  assert.match(html,/プレビュー・確認用（未公開）/);
  assert.ok(!html.includes('href="/staff/"'));
  assert.ok(!html.includes('G-ZW6GPBE9HQ')&&!html.includes('/api/analytics/track'));
  assert.ok(!fs.existsSync(path.join(root,'dist/_redirects')));
  for(const name of ['analytics','poster','staff','assets/hero-main.webp','assets/hero.png','assets/activity-community.webp','assets/scene-smiles.webp','data/site.json'])assert.ok(!fs.existsSync(path.join(root,'dist',name)),name);
  assert.ok(fs.existsSync(path.join(root,'dist/assets/kitchen_archive_001_thumb.jpg')));
  assert.ok(fs.existsSync(path.join(root,'dist/404.html')));
  assert.match(fs.readFileSync(path.join(root,'dist/_headers'),'utf8'),/noindex/);
  assert.throws(()=>build('production',{RESERVATION_URL:'https://kitchen.keyakigaoka.jp/reserve/'}));
  html=build('production',{RESERVATION_URL:'https://reserve.example.org/'});
  assert.match(html,/G-ZW6GPBE9HQ/);
  assert.ok(!html.includes('href="/staff/"'));
  assert.match(html,/location\.hostname==="kitchen\.keyakigaoka\.jp"/);
  assert.ok(!html.includes('data-preview-disabled')&&!html.includes('/api/analytics/track'));
  assert.match(fs.readFileSync(path.join(root,'dist/_redirects'),'utf8'),/\/reserve\/\* https:\/\/reserve\.example\.org\/:splat 302/);
  assert.ok(!fs.existsSync(path.join(root,'dist/analytics')));
  build('preview');
});
