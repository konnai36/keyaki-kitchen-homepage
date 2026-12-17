const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawn} = require('node:child_process');
const root = path.join(__dirname,'..');
const data = JSON.parse(fs.readFileSync(path.join(root,'html/data/site.json'),'utf8'));
const history = JSON.parse(fs.readFileSync(path.join(root,'html/data/history.json'),'utf8'));
test('site data and poster assets',()=>{
  assert.ok(data.events && data.nextEvent && Array.isArray(data.news));
  assert.ok(Array.isArray(history.posters) && history.posters.length);
  for(const p of history.posters) for(const key of ['thumb','image']){
    assert.ok(typeof p[key]==='string' && p[key].startsWith('assets/'));
    assert.ok(fs.existsSync(path.join(root,'html',p[key])),p[key]);
  }
  if(data.nextEvent.status==='scheduled'){
    assert.match(data.nextEvent.date,/^\d{4}-\d{2}-\d{2}$/);
    assert.ok(data.events[data.nextEvent.type]);
    assert.ok(data.nextEvent.title && data.nextEvent.time && data.nextEvent.menu);
  }
});
test('HTTP smoke and analytics authorization in both modes',async()=>{
  for(const preview of [false,true]){
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'keyaki-ci-'));
    const port=preview?18742:18741, base='http://127.0.0.1:'+port;
    const child=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),ANALYTICS_DATA_DIR:dir,STAFF_PASSWORD:'ci-test-only',PREVIEW_MODE:preview?'1':'0'},stdio:'ignore'});
    try{
      let res;
      for(let i=0;i<60;i++){try{res=await fetch(base);break}catch{await new Promise(r=>setTimeout(r,100))}}
      assert.ok(res,'server failed to start');assert.equal(res.status,200);
      const html=await res.text();assert.match(html,/けやきが丘地域食堂/);
      assert.equal(html.includes('プレビュー・確認用（未公開）'),preview);
      assert.equal(html.includes('googletagmanager.com/gtag/js'),!preview);
      if(preview){assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow');assert.equal((await fetch(base+'/reserve/')).status,403)}
      for(const file of ['/assets/dads.css','/assets/hero-main-mosaic.webp','/data/site.json','/data/history.json',...history.posters.flatMap(p=>['/'+p.thumb,'/'+p.image])]){const r=await fetch(base+file);assert.equal(r.status,200,file);await r.arrayBuffer()}
      assert.equal((await fetch(base+'/api/analytics/summary')).status,401);
      assert.equal((await fetch(base+'/staff/')).status,401);
      const auth={Authorization:'Basic '+Buffer.from('staff:ci-test-only').toString('base64')};
      assert.equal((await fetch(base+'/staff/',{headers:auth})).status,200);
      assert.equal((await fetch(base+'/api/analytics/track',{method:'POST',body:JSON.stringify({path:'/ci-test'})})).status,200);
      const summary=await fetch(base+'/api/analytics/summary',{headers:auth});
      assert.equal(summary.status,200);assert.equal((await summary.json()).totals.pageViews,1);
    }finally{child.kill();await new Promise(r=>{if(child.exitCode!==null||child.signalCode!==null)r();else child.once('exit',r)});fs.rmSync(dir,{recursive:true,force:true})}
  }
});
