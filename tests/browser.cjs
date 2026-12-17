const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch();
 try{
  fs.mkdirSync('test-results',{recursive:true});
  for(const [name,settings] of [['desktop',{viewport:{width:1440,height:1000}}],['mobile',devices['iPhone 13']],['android',{viewport:{width:360,height:800},deviceScaleFactor:2,isMobile:true,hasTouch:true}],['small',{viewport:{width:320,height:700},isMobile:true,hasTouch:true}],['tablet',{viewport:{width:768,height:1024},hasTouch:true}]]){
   const context=await browser.newContext(settings);
   await context.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:18743'?route.continue():route.abort());
   const page=await context.newPage();const errors=[];const failures=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('response',r=>{if(r.url().startsWith('http://127.0.0.1:18743')&&r.status()>=400)failures.push(r.status()+' '+r.url())});
   await page.goto('http://127.0.0.1:18743/',{waitUntil:'networkidle'});
   await page.locator('h1').waitFor();
   assert.match(await page.title(),/けやきが丘地域食堂/);
   assert.equal(await page.locator('#top h1').textContent(),'横浜市都筑区で月2回開く、地域のみんなでつくる小さな食堂です。');
   assert.equal(await page.locator('#top .top-photo img').count(),1);
   const topPhoto=page.locator('#top .top-photo img');
   await topPhoto.evaluate(img=>img.decode());
   assert.ok(await topPhoto.evaluate(img=>img.naturalWidth>0));
   const photoBox=await topPhoto.boundingBox();
   assert.ok(photoBox.height<=(settings.viewport.width<=640?180:260)+1,'top photo takes too much vertical space');

   assert.deepEqual(await page.locator('main [data-section]').evaluateAll(nodes=>nodes.map(e=>e.dataset.section)),['schedule','news','archive','gallery','faq','overview']);
   assert.equal(await page.locator('.overview-card').count(),1);
   assert.equal(await page.locator('.mobile-action').count(),0);
   assert.equal(await page.locator('#site-nav a[href="#next"]').count(),1);
   assert.ok(await page.locator('footer').evaluate(e=>parseFloat(getComputedStyle(e).paddingBottom)<=24));

   assert.equal(await page.locator('#gallery img').count(),4);
   for(const img of await page.locator('#gallery img').all()){
     await img.scrollIntoViewIfNeeded();
     await img.evaluate(e=>e.decode());
     assert.ok(await img.evaluate(e=>e.naturalWidth>0));
   }

   assert.equal(await page.locator('.contact-card,.stats,.hero,.program-grid').count(),0);
   assert.equal(await page.locator('#faq details').count(),12);
   assert.equal(await page.locator('#faq details[open]').count(),0);
   const youthFaq=page.locator('#faq details').filter({hasText:'リーダー候補を募集していますか'});
   await youthFaq.locator('summary').click();
   assert.ok(await youthFaq.locator('p').isVisible());
   assert.match(await youthFaq.locator('p').textContent(),/チームビルディング/);
   await youthFaq.locator('summary').click();
   assert.equal(await page.locator('#faq details[open]').count(),0);
   assert.ok(await page.getByText('プレビュー・確認用（未公開）',{exact:false}).isVisible());
   await page.locator('.poster-button').first().waitFor();
   await page.waitForFunction(()=>{const img=document.querySelector('.poster-button img');return img?.complete&&img.naturalWidth>0});
   await page.waitForFunction(()=>{const a=document.querySelector('#poster-archive'),c=a.querySelector('.archive-card');return Math.abs(a.clientHeight-c.getBoundingClientRect().height)<=3});
   const poster=await page.locator('.poster-button img').first().evaluate(img=>({ratio:img.getBoundingClientRect().width/img.getBoundingClientRect().height,natural:img.naturalWidth/img.naturalHeight}));
   assert.ok(Math.abs(poster.ratio-poster.natural)<.025,'poster aspect ratio distorted');
   assert.equal(await page.locator('main [data-section] > .shell > .section-head').count(),6);

   await page.locator('.poster-button').first().click();
   await page.locator('#poster-modal.is-open').waitFor();
   await page.locator('.poster-close').click();
   assert.ok(await page.locator('[data-preview-disabled]').count()>0);
   assert.equal(await page.locator('a.staff').count(),0);
   if(name!=='desktop'){const toggle=page.locator('.nav-toggle');await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');await toggle.click()}
   await page.screenshot({path:'test-results/'+name+'.png',fullPage:true,animations:'disabled'});
   const layout=await page.evaluate(()=>{
     const width=screen.width; const viewport=document.documentElement.clientWidth;
     const boxes=[...document.querySelectorAll('.shell,.event-card,.event-body,.hero-grid,.hero-copy,.hero-visual,.news-card')].map(e=>({name:e.className,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}));
     return {width,viewport,scroll:document.documentElement.scrollWidth,inner:window.innerWidth,overflow:boxes.filter(b=>b.left < -2 || b.right > viewport+2)};
   });
   const expected=settings.viewport.width;
   assert.ok(layout.viewport<=expected+2 && layout.inner<=expected+2 && layout.scroll<=expected+2 && !layout.overflow.length, name+' viewport overflow '+JSON.stringify(layout));
   for(const card of await page.locator('.event-card').all()){
     const kind=await card.getAttribute('data-event-type');
     assert.ok(['breakfast','dinner'].includes(kind));
     if(await card.getAttribute('data-reservation-open')==='false'){
       assert.equal(await card.locator('a.event-reserve').count(),0);
       assert.equal(await card.locator('.event-policy').textContent(), '予約受付前');
     }else{
       assert.equal(await card.locator('a.event-reserve').count(),1);
     }
     const color=await card.evaluate(e=>getComputedStyle(e).borderLeftColor);
     assert.equal(color,kind==='breakfast'?'rgb(145, 70, 94)':'rgb(62, 95, 124)');
     assert.equal(await card.locator('.event-title img').getAttribute('src'),'/assets/lucide/'+(kind==='breakfast'?'sun':'moon')+'.svg');
     assert.ok(await card.locator('.event-title img').evaluate(img=>img.complete&&img.naturalWidth>0));
     if(expected<=640)assert.ok((await card.boundingBox()).height<=230,'event card too tall '+name);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
   await context.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
