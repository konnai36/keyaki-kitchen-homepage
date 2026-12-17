const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch();
 try{
  fs.mkdirSync('test-results',{recursive:true});
  for(const [name,settings] of [['desktop',{viewport:{width:1440,height:1000}}],['mobile',devices['iPhone 13']]]){
   const context=await browser.newContext(settings);
   await context.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:18743'?route.continue():route.abort());
   const page=await context.newPage();const errors=[];const failures=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('response',r=>{if(r.url().startsWith('http://127.0.0.1:18743')&&r.status()>=400)failures.push(r.status()+' '+r.url())});
   await page.goto('http://127.0.0.1:18743/',{waitUntil:'networkidle'});
   await page.locator('h1').waitFor();
   assert.match(await page.title(),/けやきが丘地域食堂/);
   assert.ok(await page.getByText('プレビュー・確認用（未公開）',{exact:false}).isVisible());
   await page.locator('.poster-button').first().waitFor();
   await page.locator('.poster-button').first().click();
   await page.locator('#poster-modal.is-open').waitFor();
   await page.locator('.poster-close').click();
   assert.ok(await page.locator('[data-preview-disabled]').count()>0);
   assert.equal(await page.locator('a.staff').getAttribute('href'),'#');
   if(name==='mobile'){const toggle=page.locator('.nav-toggle');await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');await toggle.click()}
   await page.screenshot({path:'test-results/'+name+'.png',fullPage:true,animations:'disabled'});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'horizontal overflow '+name);
   assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
   await context.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
