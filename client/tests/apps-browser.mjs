// Real HTTP against an isolated memory backend; never load server/.env or call AI.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { once } from 'node:events'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
const require = createRequire(import.meta.url)
const {createApp}=require('../../server/server.js')
const {createMemoryRepositories}=require('../../server/database/memory-repositories.js')
const {seedData}=require('../../server/database/seed.js')
const {bootstrapAdmin}=require('../../server/database/bootstrap-admin.js')
const roles=[['student',5173],['teacher',5174],['admin',5175]]
for(const [role,port] of roles) process.env[role.toUpperCase()+'_PUBLIC_ORIGIN']=`http://localhost:${port}`
process.env.AUTH_LEGACY_ENABLED='false'
process.env.NODE_ENV='test'
if(process.env.MONGO_URI)throw Error('Browser integration requires isolated memory mode.')
const storage=await mkdtemp(join(tmpdir(),'study-apps-'))
const previews=[];let backend,browser
try {
  const repositories=createMemoryRepositories(seedData())
  await bootstrapAdmin(repositories,{BOOTSTRAP_ADMIN:'true',ADMIN_BOOTSTRAP_EMAIL:'admin@example.test',ADMIN_BOOTSTRAP_DISPLAY_NAME:'Test Admin',ADMIN_BOOTSTRAP_PASSWORD:'test-admin-password'})
  let conversionCalls = 0
  const aiClient = { async convertMaterial({materialId,bytes,filename,mimeType}) {
    assert.equal(filename,'browser-video.mp4'); assert.equal(mimeType,'video/mp4'); assert.equal(bytes.toString(),'synthetic browser media fixture')
    conversionCalls++
    if (conversionCalls === 1) throw Object.assign(Error('Simulated busy worker'),{code:'AI_BUSY',status:503})
    return {data:{materialId,language:'en',plainText:'Structured fixture notes',sections:[{sectionId:'s1',title:'Fixture lesson',text:'Structured fixture notes'}],warnings:[],transcript:{text:'Original fixture speech',segments:[{segmentId:'seg-1',startSeconds:0,endSeconds:1.25,text:'Original fixture speech'}]}}}
  }, generateQuiz(){throw Error('AI must not be called')} }
  backend=createApp({repositories,materialStorageRoot:storage,aiClient}).listen(0,'127.0.0.1')
  await once(backend,'listening')
  for(const [role,port] of roles){
    const root=fileURLToPath(new URL(`../apps/${role}/`,import.meta.url))
    previews.push(await preview({configFile:false,root,preview:{host:'localhost',port,strictPort:true,proxy:{'/api':`http://127.0.0.1:${backend.address().port}`}}}))
  }
  process.env.NODE_ENV='test' // Vite preview must not turn local test cookies into production cookies.
  browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'msedge'})
  const context=await browser.newContext(), pages={};const crashes=[]
  for(const [role,port] of roles){const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>crashes.push(e.message));await page.goto(`http://localhost:${port}`);pages[role]=page}
  const heading=(page,name)=>page.getByRole('heading',{name,exact:true}).first().waitFor()
  async function login(page,email,password){await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click()}
  const {student,teacher,admin}=pages
  await heading(student,'Student sign in');await heading(teacher,'Teacher sign in');await heading(admin,'Admin sign in')
  await login(student,'student@example.test','student-pass');await heading(student,'Course dashboard')
  await login(teacher,'student@example.test','student-pass');await teacher.getByRole('alert').first().waitFor();await heading(teacher,'Teacher sign in')
  await login(teacher,'teacher@example.test','teacher-pass');await heading(teacher,'Course dashboard')
  await login(admin,'admin@example.test','test-admin-password');await heading(admin,'Users')
  assert.ok((await context.cookies()).some(c=>c.name==='study_student_session'))
  assert.ok((await context.cookies()).some(c=>c.name==='study_teacher_session'))
  assert.ok((await context.cookies()).some(c=>c.name==='study_admin_session'))
  console.log('PASS simultaneous isolated role sessions and wrong-role login denial')
  const screenshots=process.env.SCREENSHOT_DIR||'test-results/redesign-apps'
  await mkdir(screenshots,{recursive:true})
  for(const [role,page] of Object.entries(pages)){
    await page.setViewportSize({width:1440,height:900})
    const appearance=page.getByLabel('Appearance',{exact:true})
    for(const theme of ['light','dark']){
      await appearance.selectOption(theme)
      await page.waitForFunction(value=>document.documentElement.dataset.theme===value,theme)
      await page.screenshot({path:`${screenshots}/${role}-${theme}.png`,animations:'disabled'})
    }
    await appearance.selectOption('light')
    await page.setViewportSize({width:390,height:844})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${role} mobile layout overflows`)
    await page.setViewportSize({width:1440,height:900})
  }
  console.log('PASS dedicated application themes and mobile width; screenshots captured')
  await admin.getByText('Maya Chen',{exact:true}).waitFor()
  await admin.getByLabel('Search this page',{exact:true}).fill('Maya')
  await admin.getByText('Maya Chen',{exact:true}).waitFor()
  assert.equal(await admin.getByText('Jordan Reed',{exact:true}).count(),0)
  await admin.getByLabel('Search this page',{exact:true}).fill('')
  await admin.getByLabel('Role',{exact:true}).selectOption('Teacher')
  await admin.getByText('Jordan Reed',{exact:true}).waitFor()
  assert.equal(await admin.getByText('Maya Chen',{exact:true}).count(),0)
  await admin.getByLabel('Role',{exact:true}).selectOption('')
  await admin.getByRole('button',{name:'Create user',exact:true}).click()
  await admin.getByLabel('Display name',{exact:true}).waitFor()
  await admin.getByRole('button',{name:'Cancel',exact:true}).click()
  assert.equal(await admin.getByLabel('Display name',{exact:true}).count(),0)
  console.log('PASS Admin page-local filters and creation form controls')
  await admin.getByRole('link',{name:'Courses',exact:true}).click();await heading(admin,'Courses')
  await admin.getByRole('link',{name:'Topics',exact:true}).first().click();await heading(admin,'Topics')
  await admin.getByLabel('Topic name',{exact:true}).fill('Browser integration topic');await admin.getByRole('button',{name:'Create',exact:true}).click();await admin.getByText('Browser integration topic',{exact:true}).waitFor()
  await teacher.getByRole('link',{name:'Topic Management',exact:true}).click();await heading(teacher,'Topics');await teacher.getByText('Browser integration topic',{exact:true}).waitFor()
  await teacher.getByLabel('Topic name',{exact:true}).fill('Teacher integration topic');await teacher.getByRole('button',{name:'Create',exact:true}).click();await teacher.getByText('Teacher integration topic',{exact:true}).waitFor()
  await admin.getByRole('button',{name:'Refresh / first page'}).click();await admin.getByText('Teacher integration topic',{exact:true}).waitFor()
  console.log('PASS Admin and assigned Teacher share course Topic management')
  // Exercise the public media workflow using deterministic AI output, not a real provider or video decoder.
  await student.getByRole('link',{name:'Lecture Materials',exact:true}).click();await heading(student,'Lecture materials')
  await student.getByRole('link',{name:'Upload material',exact:true}).click();await heading(student,'Upload lecture material')
  await student.getByLabel('Choose file',{exact:true}).setInputFiles({name:'browser-video.mp4',mimeType:'video/mp4',buffer:Buffer.from('synthetic browser media fixture')})
  await student.getByRole('checkbox',{name:'Introduction',exact:true}).check()
  await student.getByRole('button',{name:'Confirm upload',exact:true}).click();await student.getByRole('link',{name:'Open lecture',exact:true}).click();await heading(student,'browser-video.mp4')
  await student.getByRole('button',{name:'Process material',exact:true}).click()
  const retry=student.getByRole('button',{name:'Retry conversion',exact:true});await retry.waitFor();await student.getByText(/Material conversion failed/).first().waitFor()
  assert.equal(await student.getByRole('heading',{name:'Structured lecture notes',exact:true}).count(),0)
  await retry.click();await heading(student,'Structured lecture notes');await heading(student,'Original transcript');await student.getByText('00:00.000 – 00:01.250',{exact:true}).waitFor()
  await student.reload();await heading(student,'Original transcript');await student.getByText('Original fixture speech',{exact:true}).first().waitFor()
  await teacher.reload();await heading(teacher,'Topics');await teacher.getByRole('link',{name:'Lecture Materials',exact:true}).click();await heading(teacher,'Lecture materials');await teacher.getByRole('link',{name:'browser-video.mp4',exact:true}).click()
  await heading(teacher,'Structured lecture notes');await heading(teacher,'Original transcript');await teacher.getByText('00:00.000 – 00:01.250',{exact:true}).waitFor();assert.equal(conversionCalls,2)
  assert.equal(await teacher.getByRole('button',{name:'Generate quiz',exact:true}).count(),0)
  await student.screenshot({path:`${screenshots}/student-lecture-fixture.png`,animations:'disabled',fullPage:true})
  await teacher.screenshot({path:`${screenshots}/teacher-lecture-fixture.png`,animations:'disabled',fullPage:true})
  await student.getByRole('link',{name:'Course Dashboard',exact:true}).click();await heading(student,'Course dashboard')
  console.log('PASS MP4 upload, failed conversion retry, persisted notes and transcript shared with Teacher')
  await teacher.getByRole('button',{name:'Sign out',exact:true}).click();await heading(teacher,'Teacher sign in')
  await student.reload();await heading(student,'Course dashboard');await admin.reload();await heading(admin,'Topics');await admin.getByText('Teacher integration topic',{exact:true}).waitFor()
  console.log('PASS Teacher logout does not end Student or Admin sessions')
  await student.getByRole('button',{name:'Sign out',exact:true}).click();await heading(student,'Student sign in')
  await student.getByRole('button',{name:'Register as Student'}).click();await student.getByLabel('Display name',{exact:true}).fill('Browser Student');await student.getByLabel('Email',{exact:true}).fill('browser-student@example.test');await student.getByLabel('Password',{exact:true}).fill('browser-test-password');await student.getByRole('button',{name:'Create account'}).click();await student.getByText('Account created. Sign in to view assigned courses.').waitFor()
  await login(student,'browser-student@example.test','browser-test-password');await heading(student,'No courses assigned yet')
  await admin.getByRole('link',{name:'Users',exact:true}).click();await heading(admin,'Users');await admin.getByText('Browser Student',{exact:true}).waitFor()
  const newUser=await repositories.findUserByEmailAnyState('browser-student@example.test')
  await admin.getByRole('link',{name:'Courses',exact:true}).click();await admin.getByRole('link',{name:'Memberships',exact:true}).first().click();await heading(admin,'Memberships')
  await admin.getByLabel('Search name or email',{exact:true}).fill('browser-student@example.test');await admin.getByRole('button',{name:'Search',exact:true}).click();await admin.getByRole('option',{name:'Browser Student — browser-student@example.test (Student)',exact:true}).waitFor({state:'attached'});await admin.getByLabel('Select user',{exact:true}).selectOption({label:'Browser Student — browser-student@example.test (Student)'});assert.equal(await admin.getByLabel('Select user',{exact:true}).inputValue(),newUser.id);await admin.getByRole('button',{name:'Assign selected user',exact:true}).click();await admin.getByText('Browser Student',{exact:true}).waitFor()
  await student.getByRole('button',{name:'Refresh courses',exact:true}).click();await heading(student,'Course dashboard')
  console.log('PASS public Student registration, no-course state and trusted assignment')
  assert.deepEqual(crashes,[])
} catch (error) {
  console.error('=== INTEGRATION DIAGNOSTICS ===')
  console.error('NODE_ENV:', process.env.NODE_ENV)

  if (browser) {
    for (const ctx of browser.contexts()) {
      for (const page of ctx.pages()) {
        console.error('PAGE:', page.url())
        console.error(
          'BODY:',
          await page.locator('body').innerText()
        )
      }

      console.error(
        'COOKIES:',
        (await ctx.cookies()).map(c => ({
          name: c.name,
          domain: c.domain,
          secure: c.secure,
          sameSite: c.sameSite
        }))
      )
    }
  }

  throw error
} finally {
  await browser?.close();for(const server of previews)await new Promise(resolve=>server.httpServer.close(resolve));if(backend)await new Promise(resolve=>backend.close(resolve));await rm(storage,{recursive:true,force:true})
}
