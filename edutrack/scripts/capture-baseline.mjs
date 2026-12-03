import { chromium as playwright } from '../frontend/node_modules/playwright/index.mjs';
import chromium from '../frontend/node_modules/@sparticuz/chromium/build/index.js';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repo=path.dirname(root),front=path.join(root,'frontend'),local=path.join(root,'.local'),evidence=path.join(repo,'docs/edutrack/evidence');
fs.mkdirSync(local,{recursive:true});fs.mkdirSync(evidence,{recursive:true});
// Frozen reference CSS preserves the original V3 render without its old compiler.
const css=path.join(front,'vendor/baseline-v3.css');
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1','--directory',repo],{stdio:'ignore'});let browser;
try{
 for(let n=0;n<100;n++){try{if((await fetch('http://127.0.0.1:8765')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 const binary=path.join(local,'chromium/chromium');
 browser=await playwright.launch(fs.existsSync(binary)?{executablePath:binary,args:chromium.args.filter(a=>a!=='--single-process'&&!a.includes('disable-web-security')&&!a.includes('disable-site-isolation-trials')&&!a.includes('IsolateOrigins'))}:{});
 for(const width of [375,768,1440]){
  const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:'reduce'});
  await page.route('https://cdn.tailwindcss.com/**',r=>r.fulfill({contentType:'text/javascript',body:'window.tailwind={};'}));
  await page.route('https://cdn.tailwindcss.com/',r=>r.fulfill({contentType:'text/javascript',body:'window.tailwind={};'}));
  await page.route('https://cdn.jsdelivr.net/npm/chart.js',r=>r.fulfill({contentType:'text/javascript',path:path.join(front,'node_modules/chart.js/dist/chart.umd.js')}));
  await page.route('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/**',r=>{const f=r.request().url().split('/6.4.0/')[1];return r.fulfill({path:path.join(front,'node_modules/@fortawesome/fontawesome-free',f),contentType:f.endsWith('.css')?'text/css':'font/woff2'});});
  await page.goto('http://127.0.0.1:8765/static/Edutrack/',{waitUntil:'networkidle'});
  await page.addStyleTag({path:css});await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important}'});await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:path.join(evidence,`baseline-login-${width}.png`)});
  await page.locator('#login-screen button').click();await page.getByText('Riesgo Alto Detectado',{exact:true}).waitFor();
  await page.screenshot({path:path.join(evidence,`baseline-dashboard-${width}.png`)});
  await page.getByRole('button',{name:'Ver Todos los Alumnos',exact:true}).click();await page.getByText('Todos los Alumnos (Vista Institucional)',{exact:true}).waitFor();
  await page.screenshot({path:path.join(evidence,`baseline-students-${width}.png`)});await page.close();
 }
 console.log('PASS: unmodified V3 reference captured at 375, 768 and 1440 px');
}finally{await browser?.close();server.kill();}
