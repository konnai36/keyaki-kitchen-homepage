// Cloudflare Pages Git integration: never deploy unknown branches.
const {execFileSync}=require('node:child_process');
const branch=process.env.CF_PAGES_BRANCH;
if(branch!=='preview'&&branch!=='main')throw Error('Only preview and main may deploy');
if(branch==='main'&&process.env.CF_PRODUCTION_ENABLED!=='true')throw Error('Production deployment is disabled until explicitly enabled');
console.log('Cloudflare Pages build: '+branch+' / '+(process.env.CF_PAGES_COMMIT_SHA||'local'));
execFileSync(process.execPath,['--test','tests/static.test.cjs','tests/pages-router.test.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['scripts/build-static.cjs'],{stdio:'inherit',env:{...process.env,SITE_MODE:branch==='main'?'production':'preview'}});
