import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const cwd=fileURLToPath(new URL('..',import.meta.url));
const server=spawn('.venv/bin/python',['-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8123','--no-access-log'],{cwd,stdio:['ignore','ignore','inherit'],env:{...process.env,APP_ENV:'test',APP_ORIGIN:'http://127.0.0.1:8123',DATABASE_URL:'sqlite://',BOOTSTRAP_PASSWORD:'synthetic-ui-password-29'}});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8123/healthz')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,headless:true,args:['--no-sandbox','--no-zygote','--single-process','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8123/Edutrack/');
 await page.getByLabel('Usuario',{exact:true}).fill('coordinacion');await page.getByLabel('Contraseña',{exact:true}).fill('synthetic-ui-password-29');
 await page.getByRole('button',{name:'Ingresar al espacio'}).click();await page.getByRole('heading',{name:'Una mirada a las trayectorias'}).waitFor();
 await page.getByRole('button',{name:'Documentos',exact:true}).click();
 const csv='student_key,student_name,year,course,division,subject,term,kind,raw_value,notes,checked\nSYNTH-101,Estudiante ficticio,2026,6,C,Matemática,1,numeric,8,,false\nSYNTH-101,Estudiante ficticio,2026,6,C,Matemática,2,numeric,9,,false\n';
 await page.getByLabel('Seleccioná el archivo').setInputFiles({name:'sintetico.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
 await page.getByRole('button',{name:'Cargar documentos',exact:true}).click();await page.getByRole('button',{name:'Revisar',exact:true}).click();
 await page.getByRole('checkbox',{name:'Verificado con el original'}).first().waitFor();
 for(const check of await page.getByRole('checkbox',{name:'Verificado con el original'}).all())await check.check();
 await page.getByRole('button',{name:'Guardar borrador'}).click();await page.getByText('2 de 2 filas verificadas · guardado',{exact:true}).waitFor();
 page.on('dialog',d=>d.accept());await page.getByRole('button',{name:'Revisar y aprobar'}).click();await page.getByText('Aprobado',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Registros verificados',exact:true}).click();await page.getByRole('heading',{name:'2 registros',exact:true}).waitFor();
 await page.getByRole('button',{name:'Vista general',exact:true}).click();await page.getByText('8,5',{exact:true}).first().waitFor();
 fs.mkdirSync(cwd+'/test-results',{recursive:true});await page.screenshot({path:cwd+'/test-results/dashboard-desktop.png',fullPage:true});
 await page.getByRole('button',{name:'Asistente',exact:true}).click();await page.getByRole('button',{name:'Resumen del espacio'}).click();await page.getByRole('heading',{name:'Resultado verificado'}).waitFor();
 await page.getByRole('button',{name:'Configuración',exact:true}).click();await page.getByRole('heading',{name:'Servicios conectados'}).waitFor();
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Vista general',exact:true}).click();await page.getByRole('heading',{name:'Una mirada a las trayectorias'}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'Mobile horizontal overflow');
 await page.screenshot({path:cwd+'/test-results/dashboard-mobile.png',fullPage:true});assert.deepEqual(errors,[]);
 console.log('Browser workflow passed: login, CSV, review, approval, records, dashboard, assistant, settings, mobile layout; no JS errors.');
}finally{await browser?.close();server.kill('SIGTERM');}
