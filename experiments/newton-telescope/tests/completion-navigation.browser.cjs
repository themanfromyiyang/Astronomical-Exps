/* Exercise completion and assembly with the same controls students use. */
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch();
 try{
 for(const width of [1920,1280]){
  const p=await b.newPage({viewport:{width,height:width*9/16},reducedMotion:'reduce'});
  p.setDefaultTimeout(9000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const base = process.env.BASE_URL || 'http://127.0.0.1:8793';
  await p.goto(new URL('/experiments/newton-telescope/', base).href);
  const objective=p.locator('.newton-objective__confirm'),dlg=p.locator('.newton-completion-dialog'),stay=dlg.locator('.newton-completion-stay'),next=dlg.locator('.newton-completion-confirm');
  const style=locator=>locator.evaluate(button=>{const s=getComputedStyle(button);return Object.fromEntries(['backgroundColor','color','borderTopColor','borderTopWidth','borderRadius','fontFamily','fontSize','fontWeight','height'].map(n=>[n,s[n]]))});
  await objective.waitFor();await p.evaluate(()=>document.fonts.ready);
  const expected=await style(objective);
  await objective.click();
  const installation=p.locator('dialog.operation-spotlight[open]').filter({has:p.locator('.newton-install-gesture')});
  await installation.getByRole('button').press('Space');await installation.waitFor({state:'hidden'});
  for(const selector of ['[data-mirror=plane]','[data-mirror=concave]','[data-mirror=convex]','[data-table-lens=concave]','[data-table-lens=convex]']){
   await p.locator(selector).click();
   await p.locator('[data-mount-optic]').click();
   if(selector==='[data-mirror=concave]'){
    const guide=p.locator('dialog.operation-spotlight[open]');
    await guide.getByRole('button').press('Space');await guide.waitFor({state:'hidden'});
   }
  }
  await dlg.waitFor();assert.equal(await p.evaluate(()=>Newton.course.get().seen.length),5);
  assert.deepEqual(await style(stay),expected);assert.deepEqual(await style(next),expected);
  const firstBox=await dlg.boundingBox();await stay.click();await dlg.waitFor({state:'hidden'});
  await p.locator('#finish-mirrors').click();await dlg.waitFor();assert.deepEqual(await dlg.boundingBox(),firstBox);
  await next.click();
  const assemblyGoal=p.locator('.newton-objective[open]');
  await assemblyGoal.waitFor();
  assert.match(await assemblyGoal.innerText(),/\u671b\u8fdc\u955c\u7ec4\u88c5/);
  await objective.click();await assemblyGoal.waitFor({state:'hidden'});
  await p.locator('[data-assembly-mirror=concave]').click();
  await p.locator('.assembly-slot.concave').click();
  assert.deepEqual(await p.evaluate(()=>Newton.course.get().installed),['primary']);
  await p.locator('.newton-stepper [data-step=mirrors]').click();await assemblyGoal.waitFor();await objective.click();await assemblyGoal.waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>Newton.course.get().stage),'mirrors');
  assert.deepEqual(errors,[]);console.log('PASS',width,'five lenses, matching buttons, stay/reopen, assembly and stepper return');
  await p.close();
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
