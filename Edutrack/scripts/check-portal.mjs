// Public demo integration check; uses disposable local SQLite and fictional browser state.
import {chromium, expect} from '../portal/node_modules/@playwright/test/index.mjs';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const cwd=fileURLToPath(new URL('..',import.meta.url));
const server=spawn(process.env.TEST_PYTHON||cwd+'/.venv/bin/python',['-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8126','--no-access-log'],{cwd,stdio:['ignore','ignore','inherit'],env:{...process.env,APP_ENV:'test',APP_ORIGIN:'http://127.0.0.1:8126',DATABASE_URL:'sqlite://',BOOTSTRAP_PASSWORD:'synthetic-test-password-29',GROQ_API_KEY:'',AI_ENABLED:'false'}});
let browser;
try {
  for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8126/healthz')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({executablePath:process.env.TEST_CHROMIUM,headless:true,args:['--no-sandbox','--no-zygote','--single-process','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  await page.goto('http://127.0.0.1:8126/Edutrack/demo/');
  await expect(page.getByRole('heading',{name:'EduTrack',exact:true})).toBeVisible();
  await expect(page.locator('.creator-credit')).toContainText('Nicolás Medina');
  await expect(page.locator('.creator-credit')).toContainText('Colegio Nacional Bartolomé Mitre');
  await page.getByRole('button',{name:/Lumi/}).click();
  await page.locator('.lumi-topics button').first().click();
  await expect(page.locator('.lumi-answer')).toContainText('simulados');
  await page.locator('.lumi-close').click();
  mkdirSync(cwd+'/test-results',{recursive:true});
  await page.screenshot({path:cwd+'/test-results/portal-welcome.png',fullPage:true,animations:'disabled'});
  let screens=0;
  for(const role of ['preceptor','directivo','docente','alumno','tutor','orientacion','admin']) {
    await page.getByLabel('Elegí un perfil de ejemplo').selectOption(role+'1');
    await page.getByRole('button',{name:'Entrar a la demostración'}).click();
    await expect(page.locator('main')).toBeVisible();
    const names=await page.locator('aside nav button').allTextContents();
    for(const name of names){
      await page.locator('aside nav').getByRole('button',{name,exact:true}).click();
      await expect(page.getByText('Cargando información…',{exact:true})).toHaveCount(0);
      await expect(page.locator('main [role=alert]')).toHaveCount(0);
      screens++;
    }
    if(role==='docente') {
      await page.locator('aside nav').getByRole('button',{name:'Planillas de ejemplo',exact:true}).click();
      await page.getByRole('button',{name:'Cargar ejemplo manual'}).click();
      await expect(page.getByRole('button',{name:'Aprobar planilla simulada'})).toBeDisabled();
      for(const checkbox of await page.getByRole('checkbox',{name:'Verificado con el original'}).all())await checkbox.check();
      await page.getByRole('button',{name:'Aprobar planilla simulada'}).click();
      await expect(page.getByRole('heading',{name:'Revisión completada'})).toBeVisible();
    }
    await page.getByRole('button',{name:'Cambiar identidad'}).click();
  }
  await page.getByLabel('Elegí un perfil de ejemplo').selectOption('preceptor1');
  await page.getByRole('button',{name:'Entrar a la demostración'}).click();
  await expect(page.getByText('Cargando información…',{exact:true})).toHaveCount(0);
  await page.screenshot({path:cwd+'/test-results/portal-desktop.png',fullPage:true,animations:'disabled'});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'Mobile horizontal overflow');
  await page.getByRole('button',{name:'Abrir menú'}).click();
  await page.locator('aside nav').getByRole('button',{name:'Planillas de ejemplo'}).click();
  await expect(page.getByRole('heading',{name:'Revisión completada'})).toBeVisible();
  await expect.poll(async()=>{const box=await page.locator('aside').boundingBox();return box.x+box.width;}).toBeLessThanOrEqual(0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'Mobile table horizontal overflow');
  await page.screenshot({path:cwd+'/test-results/portal-mobile.png',fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:/Lumi/}).click();
  await expect(page.locator('.lumi-panel')).toBeVisible();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'Mobile Lumi overflow');
  await page.locator('.lumi-close').click();
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('.team-credit').click();
  await expect(page).toHaveURL(/\/equipo\/$/);
  await expect(page.getByRole('heading',{level:1})).toContainText('Las grandes ideas');
  assert.deepEqual(await page.locator('[data-member]').evaluateAll(nodes=>nodes.map(n=>n.dataset.member)),['Alison Cardozo','Daniel Medina','Rocío Monteros','Iara Toledo','Joan Toledo','Amy Zapata','Nicolás Medina']);
  await expect(page.locator('.letter')).toContainText('la libertad de pensar sin límites');
  await expect(page.locator('.letter')).toContainText('Mis hobbies:');
  await expect.poll(()=>page.locator('.lumi-launch img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
  await page.screenshot({path:cwd+'/test-results/team-desktop.png',animations:'disabled'});
  await page.locator('#personas').screenshot({path:cwd+'/test-results/team-profiles.png',animations:'disabled'});
  await page.locator('#lumi').scrollIntoViewIfNeeded();
  await expect.poll(()=>page.locator('.lumi-portrait img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
  await page.locator('#lumi').screenshot({path:cwd+'/test-results/team-lumi.png',animations:'disabled'});
  await page.locator('[data-open-lumi]').click();
  await page.getByRole('button',{name:'El colegio',exact:true}).click();
  await page.getByRole('button',{name:'Una historia que continúa',exact:true}).click();
  await expect(page.locator('.lumi-answer')).toContainText('1865');
  await expect(page.locator('.lumi-sources a')).toHaveAttribute('href','https://ciidept.edu.ar/repositorio/ColNacional/HistoriaCN.html');
  // Only the fixed topic reaches the provider, even when a visitor writes private text.
  let guideBody;
  await page.route('**/api/guide',route=>{guideBody=route.request().postDataJSON();return route.fulfill({json:{mode:'ai_guide',text:'Explicación de prueba sobre la historia del colegio.'}})});
  await page.getByLabel('¿Qué te gustaría conocer?').fill('historia del colegio dato-personal-que-no-sale');
  await page.getByRole('button',{name:'Buscar',exact:true}).click();
  await page.locator('.lumi-ai').click();
  await expect(page.locator('.lumi-mode')).toContainText('Explicación con IA');
  assert.deepEqual(guideBody,{topic:'school_history'});
  await page.getByLabel('¿Qué te gustaría conocer?').fill('horarios actuales del colegio');
  await page.getByRole('button',{name:'Buscar',exact:true}).click();
  await expect(page.locator('.lumi-answer')).toContainText('No tengo verificados');
  await page.getByLabel('¿Qué te gustaría conocer?').fill('xyzxyz');
  await page.getByRole('button',{name:'Buscar',exact:true}).click();
  await expect(page.locator('.lumi-answer')).toContainText('no tengo una respuesta verificada');
  await expect(page.locator('.lumi-ai')).toBeDisabled();
  await page.locator('.lumi-close').click();
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:cwd+'/test-results/team-mobile.png',animations:'disabled'});
  for(const detail of await page.locator('.person-card details').all())await detail.locator('summary').click();
  await expect(page.locator('#iara-toledo .person-story')).toBeVisible();
  await expect(page.locator('#iara-toledo .person-story')).toContainText('elaboración de los esquemas');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'Team mobile horizontal overflow');
  await page.getByRole('button',{name:/Lumi/}).click();
  await page.getByRole('button',{name:'El equipo',exact:true}).click();
  await page.getByRole('button',{name:'Las personas detrás de EduTrack',exact:true}).click();
  await page.screenshot({path:cwd+'/test-results/lumi-mobile.png',animations:'disabled'});
  assert.equal(await page.locator('.lumi-panel').evaluate(el=>el.scrollWidth>el.clientWidth),false,'Lumi dialog horizontal overflow');
  await page.keyboard.press('Escape');
  await expect(page.locator('.lumi-panel')).not.toBeVisible();
  await page.goto('http://127.0.0.1:8126/Edutrack/');
  await expect(page.locator('.team-credit')).toHaveAttribute('href','http://127.0.0.1:8126/Edutrack/demo/equipo/');
  assert.deepEqual(errors,[]);
  console.log(`Passed ${screens} role screens, planilla approval, seven ordered team biographies, avatar, source links, fixed-topic AI privacy, honest unknown answers, desktop/mobile layouts; no JS errors.`);
} finally {await browser?.close();server.kill('SIGTERM');}
