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
  const data=JSON.parse(fs.readFileSync(path.join(root,'html/data/site.json'),'utf8'));
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const expected=[data.nextEvent,...(data.upcomingEvents||[])].filter(e=>e.status==='scheduled'&&e.date>=today).map(e=>e.date).sort();
  assert.deepEqual([...html.matchAll(/data-event-date="([^"]+)"/g)].map(m=>m[1]),expected);
  for(const event of [data.nextEvent,...(data.upcomingEvents||[])].filter(e=>expected.includes(e.date))){
    const card=[...html.matchAll(/<article class="event-card[^>]*>[\s\S]*?<\/article>/g)].map(m=>m[0]).find(s=>s.includes('data-event-date="'+event.date+'"'));
    assert.ok(card,event.date);
    assert.equal(card.includes('class="button event-reserve"'),event.reservationOpen===true && event.reservationStatus!=='none' && !!event.reservationUrl,event.date);
    if(event.reservationOpen!==true)assert.match(card,/予約受付前|予約不要/);
  }
  assert.deepEqual([...html.matchAll(/data-section="([^"]+)"/g)].map(m=>m[1]),['schedule','news','archive','gallery','faq','overview']);
  for(const removed of ['class="contact-card"','class="stats"','id="about"','id="program"','id="join"','id="support"','ごはんを囲めば','地域のみんなの食堂です','こんな場所を目指しています'])assert.ok(!html.includes(removed),removed);
  assert.match(html,/class="top-photo"><img src="\/assets\/activity-community-mosaic.webp"/);
  assert.ok(!html.includes("mobile-action")&&!html.includes("ctaBlockers"));
  assert.match(html,/<h1>横浜市都筑区で月2回開く、地域のみんなでつくる小さな食堂です。<\/h1>/);
  assert.match(html,/団体概要・お問い合わせ/);
  for(const name of ["横浜市「こどもの居場所」","こども食堂ネットワーク","全国こども食堂支援センター・むすびえ","子育て支援情報サービスかながわ","タウンニュース 都筑区版","公式リンク集"])assert.ok(html.includes(name),name);
  assert.match(html,/リーダー候補を募集していますか/);
  assert.match(html,/ボランティア証明書を発行/);
  for(const question of ['一人でも参加できますか','けやきが丘住宅の住民でなくても参加できますか','子どもだけでも参加できますか','赤ちゃん連れでも参加できますか','食物アレルギーがあっても参加できますか'])assert.ok(html.includes(question),question);
  assert.match(html,/総合型選抜（旧AO入試）/);
  assert.match(html,/世代を超えて食卓を囲み/);
  assert.match(html,/プレビュー・確認用（未公開）/);
  assert.ok(!html.includes('href="/staff/"'));
  assert.ok(!html.includes('G-ZW6GPBE9HQ')&&!html.includes('/api/analytics/track'));
  assert.ok(!fs.existsSync(path.join(root,'dist/_redirects')));
  for(const name of ['analytics','poster','staff','assets/hero-main.webp','assets/hero.png','assets/activity-community.webp','assets/scene-smiles.webp','data/site.json'])assert.ok(!fs.existsSync(path.join(root,'dist',name)),name);
  for(const name of ["activity-community-mosaic.webp","activity-dining-mosaic.webp","activity-cooking-mosaic.webp","activity-meal.webp"]){assert.ok(fs.existsSync(path.join(root,'dist/assets',name)),name);assert.ok(html.includes('/assets/'+name),name);}
  assert.ok(fs.existsSync(path.join(root,'dist/assets/kitchen_archive_001_thumb.jpg')));
  assert.ok(fs.existsSync(path.join(root,'dist/404.html')));
  assert.match(fs.readFileSync(path.join(root,'dist/_headers'),'utf8'),/noindex/);
  html=build('production');
  assert.match(html,/G-ZW6GPBE9HQ/);
  assert.ok(!html.includes('href="/staff/"'));
  assert.match(html,/location\.hostname==="kitchen\.keyakigaoka\.jp"/);
  assert.ok(!html.includes('data-preview-disabled')&&!html.includes('/api/analytics/track'));
  assert.ok(!fs.existsSync(path.join(root,'dist/_redirects')));
  assert.match(html,/href="\/reserve\/"/);
  assert.ok(!fs.existsSync(path.join(root,'dist/analytics')));
  build('preview');
});
