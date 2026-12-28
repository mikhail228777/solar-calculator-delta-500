// node design/hero/render-array.cjs OUT_DIR [portrait]   (serve the repo root on :3039 first)
const {chromium}=require('playwright');const fs=require('fs');
const [,,out,mode='']=process.argv;
const pose=[-0.7965,-0.5315,-0.4074,-0.7295,1.911,-60.78,4.242];
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
const p=await b.newPage();p.on('pageerror',e=>console.log(e.message));p.on('console',m=>console.log(m.text()));
await p.goto('http://127.0.0.1:3039/design/hero/array.html?pose='+JSON.stringify(pose)+(mode?'&portrait':''));
await p.waitForFunction(()=>window.ready,null,{timeout:60000});
console.log(JSON.stringify(await p.evaluate(()=>info)));
const names=process.env.ONLY?[process.env.ONLY]:['all','shadow',0,1,2,3,4,5,6,7,8,9];
for(const n of names){const d=await p.evaluate(n=>layer(n),n);fs.writeFileSync(`${out}/pv-${n}.png`,Buffer.from(d.split(',')[1],'base64'));}
await b.close()})();
