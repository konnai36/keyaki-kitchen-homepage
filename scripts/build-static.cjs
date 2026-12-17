// Static site build. Runtime is only HTML/CSS/JS and public images.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const src=path.join(root,'html');
const out=path.join(root,'dist');
const mode=process.env.SITE_MODE||'preview';
assert.ok(['preview','production'].includes(mode),'invalid SITE_MODE');
const preview=mode==='preview';
const origin='https://kitchen.keyakigaoka.jp';
function destination(name){
  const u=new URL(process.env[name]||'');
  assert.ok(u.protocol==='https:' && u.origin!==origin && !u.username && !u.password && !u.search && !u.hash, name+' must be a verified HTTPS URL on a separate host');
  assert.ok(!u.pathname.includes(' ') && !u.pathname.includes('*'),name+' invalid path');
  return u.href.replace(/\/?$/,'/');
}
const reservation=preview?'':destination('RESERVATION_URL');
const staff=preview?'':destination('STAFF_URL');
const data=JSON.parse(fs.readFileSync(path.join(src,'data/site.json'),'utf8'));
const history=JSON.parse(fs.readFileSync(path.join(src,'data/history.json'),'utf8'));
assert.ok(data.events && data.nextEvent && Array.isArray(data.news));
assert.ok(Array.isArray(history.posters)&&history.posters.length);
if(data.nextEvent.status==='scheduled'){
  assert.match(data.nextEvent.date,/^\d{4}-\d{2}-\d{2}$/);
  assert.ok(data.events[data.nextEvent.type]&&data.nextEvent.title&&data.nextEvent.time&&data.nextEvent.menu);
}
const {renderHome}=require('../server.js');
let html=renderHome({strict:true});
assert.ok(html.includes('けやきが丘地域食堂')&&html.includes('<!-- EVENT_START -->'));
html=html.replace(/fetch\("\/api\/analytics\/track",\{[^\n]*?\}\)\.catch\(\(\)=>\{\}\);/,'');
assert.ok(!html.includes('/api/analytics/track'),'legacy analytics request remains');
html=html.replaceAll('https://kitchen.keyakigaoka.jp/assets/hero.png','https://kitchen.keyakigaoka.jp/assets/hero-main-mosaic.webp');
// No GA traffic from preview or alternate pages.dev production host.
html=html.replace(/<script\b[^>]*src=["'][^"']*googletagmanager\.com[^"']*["'][^>]*>\s*<\/script>/gi,'')
 .replace(/<script>\s*window\.dataLayer[\s\S]*?<\/script>/gi,'');
if(preview){
  html=html.replace(/<link\b[^>]*rel="canonical"[^>]*>/gi,'')
    .replace(/<\/head>/i,'<meta name="robots" content="noindex,nofollow"></head>')
    .replace(/<body>/i,'<body><div role="status" style="background:#854d0e;color:#fff;text-align:center;padding:8px;font-weight:bold">プレビュー・確認用（未公開）／予約・外部リンクは無効です</div>')
    .replace(/<a\b([^>]*?)href="([^"]*)"([^>]*?)>/gi,(all,pre,href,post)=>{
      if(href.startsWith('#'))return all;
      return '<a'+pre+'href="#" data-preview-disabled="true" aria-disabled="true"'+post+'>';
    });
}else{
  const tag='<script>if(location.hostname==="kitchen.keyakigaoka.jp"){window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date);gtag("config","G-ZW6GPBE9HQ");const s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id=G-ZW6GPBE9HQ";document.head.appendChild(s);}</script>';
  html=html.replace(/<\/head>/i,tag+'</head>');
}
html=html.replace(/<\/body>/i,'<script src="/assets/static-site.js" defer></script></body>');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
function copy(rel){
  assert.ok(!rel.includes('..')&&!path.isAbsolute(rel),rel);
  const target=path.join(out,rel);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(path.join(src,rel),target);
}
// Explicit public allow-list: do not publish entire html directory or raw photos.
for(const rel of ['assets/favicon.svg','assets/dads.css','assets/hero-main-mosaic.webp','assets/activity-community-mosaic.webp','assets/activity-dining-mosaic.webp','assets/activity-cooking-mosaic.webp','assets/activity-meal.webp','assets/dads-icons/LICENSE.txt','assets/dads-icons/history_line.svg','assets/dads-icons/house_line.svg','assets/dads-icons/child_line.svg','assets/dads-icons/money_line.svg','assets/dads-icons/family_line.svg','assets/dads-icons/specialist_line.svg'])copy(rel);
for(const p of history.posters)for(const key of ['thumb','image']){
  assert.match(p[key],/^assets\/kitchen_archive_\d{3}_(thumb|full|display)\.jpg$/);
  copy(p[key]);
}
fs.mkdirSync(path.join(out,'data'),{recursive:true});
fs.writeFileSync(path.join(out,'data/history.json'),JSON.stringify({posters:history.posters.map(({year,round,date,day,title,posterNumber,thumb,image})=>({year,round,date,day,title,posterNumber,thumb,image}))}));
fs.copyFileSync(path.join(root,'scripts/static-site.js'),path.join(out,'assets/static-site.js'));
fs.writeFileSync(path.join(out,'index.html'),html);
fs.writeFileSync(path.join(out,'404.html'),'<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="robots" content="noindex"><title>ページが見つかりません</title><p>ページが見つかりません。</p><a href="/">地域食堂ホームへ</a></html>');
fs.writeFileSync(path.join(out,'_headers'),'/\n  Cache-Control: no-cache\n  X-Content-Type-Options: nosniff\n'+(preview?'/*\n  X-Robots-Tag: noindex, nofollow\n  Content-Security-Policy: script-src \'self\' \'unsafe-inline\'; connect-src \'self\'; form-action \'none\'; frame-src \'none\'; img-src \'self\' data:; base-uri \'self\'\n':''));
if(preview)fs.writeFileSync(path.join(out,'robots.txt'),'User-agent: *\nDisallow: /\n');
else fs.writeFileSync(path.join(out,'_redirects'),'/reserve '+reservation+' 302\n/reserve/* '+reservation+':splat 302\n/staff '+staff+' 302\n/staff/* '+staff+':splat 302\n/analytics '+staff+' 302\n/analytics/* '+staff+':splat 302\n');
console.log('Built '+mode+' static site: '+out);
