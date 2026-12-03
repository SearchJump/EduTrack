import { chromium as playwright, expect } from '../frontend/node_modules/@playwright/test/index.mjs';
import chromium from '../frontend/node_modules/@sparticuz/chromium/build/index.js';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),local=path.join(root,'.local'),stage=process.env.EDUTRACK_PREVIEW_DIR || path.join(local,'demo-preview'),evidence=path.join(root,'../docs/edutrack/evidence');
if(!process.env.EDUTRACK_PREVIEW_DIR){fs.mkdirSync(path.join(stage,'Edutrack'),{recursive:true});fs.cpSync(path.join(root,'frontend/dist-demo'),path.join(stage,'Edutrack'),{recursive:true});}
const server=spawn('python3',['-m','http.server','8090','--bind','127.0.0.1','--directory',stage],{stdio:'ignore'});let browser;
try{
 for(let n=0;n<100;n++){try{if((await fetch('http://127.0.0.1:8090/Edutrack/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 const binary=path.join(local,'chromium/chromium');
 browser=await playwright.launch(fs.existsSync(binary)?{executablePath:binary,args:chromium.args.filter(a=>a!=='--single-process'&&!a.includes('disable-web-security')&&!a.includes('disable-site-isolation-trials')&&!a.includes('IsolateOrigins'))}:{});
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),apiRequests=[],errors=[];
 if(process.env.EDUTRACK_PREVIEW_DIR){for(const route of ['/','/noticias/','/Edutrack1/']){const response=await page.request.get('http://127.0.0.1:8090'+route);expect(response.status(),route).toBe(200);}}
 page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))apiRequests.push(r.url());});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto('http://127.0.0.1:8090/Edutrack/');await page.getByRole('button',{name:'Entrar a la demostración',exact:true}).click();await expect(page.getByText('90%',{exact:true})).toBeVisible();await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:path.join(evidence,'showcase-desktop.png')});
 await page.locator('nav').getByRole('button',{name:'Tomar asistencia',exact:true}).click();await expect(page.getByRole('heading',{name:'Lista de 6to A',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Marcar todos presentes'}).click();await page.getByRole('button',{name:'Confirmar selección'}).click();await page.getByRole('button',{name:'Guardar asistencia',exact:true}).click();await expect(page.getByText(/guardada en este navegador/)).toBeVisible();
 await page.reload();await expect(page.locator('tbody tr').first().getByRole('button',{name:'Presente',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.locator('nav').getByRole('button',{name:'Alertas tempranas',exact:true}).click();await expect(page.getByText('93,3%',{exact:true})).toBeVisible();
 for(const role of ['directivo','docente','alumno','tutor','orientacion','admin']){
  await page.getByRole('button',{name:'Cambiar identidad',exact:true}).click();await expect(page.getByRole('button',{name:'Entrar a la demostración',exact:true})).toBeVisible();await page.getByRole('combobox').selectOption(role+'1');await page.getByRole('button',{name:'Entrar a la demostración',exact:true}).click();await expect(page.locator('.sidebar')).toBeVisible();
  for(const label of await page.locator('nav button').allTextContents()){await page.locator('nav').getByRole('button',{name:label,exact:true}).click();await expect(page.locator('[role=alert]')).toHaveCount(0);await page.getByRole('button',{name:'Ayuda de la pantalla'}).click();await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);}
 }
 expect(apiRequests).toEqual([]);expect(errors).toEqual([]);fs.writeFileSync(path.join(evidence,'showcase.json'),JSON.stringify({synthetic_only:true,api_requests:apiRequests,console_errors:errors,browser_persistence:true,roles:7},null,2)+'\n');console.log('PASS: compiled demo, seven masks, persistence, no API requests or JS errors');
}finally{await browser?.close();server.kill();}
