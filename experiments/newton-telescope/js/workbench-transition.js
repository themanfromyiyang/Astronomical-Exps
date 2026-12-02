/* Layer orchestration. Course state remains synchronous and owns all gates. */
(function(N){
  'use strict';
  const stage=document.querySelector('.observatory'),viewport=document.querySelector('#viewport'),consolePanel=document.querySelector('.console');
  const studyWall=document.createElement('div');studyWall.className='assembly-study-wall';studyWall.dataset.studyLayer='wall';studyWall.setAttribute('aria-hidden','true');stage.append(studyWall);
  const table=document.createElement('div');table.className='workbench-table';table.dataset.studyLayer='desk';table.setAttribute('aria-hidden','true');stage.append(table);
  const assembly=document.createElement('section');assembly.className='assembly-preview';assembly.setAttribute('aria-label','牛顿望远镜组装台');
  assembly.innerHTML='<img class="assembly-telescope" src="assets/studio-final/rear-cutaway.png" alt="待组装的复古牛顿望远镜" draggable="false"><img class="assembly-telescope assembly-installed-primary" src="assets/studio-final/primary.png" alt="" hidden><img class="assembly-telescope assembly-installed-secondary" src="assets/studio-final/secondary.png" alt="" hidden><img class="assembly-telescope assembly-front" src="assets/studio-final/front.png" alt="" draggable="false"><div class="assembly-caption"><strong>组装牛顿望远镜</strong></div>';
  stage.append(assembly);
  const tray=document.createElement('div');tray.className='assembly-mirror-tray';tray.setAttribute('aria-label','组装镜片托盘');
  document.querySelectorAll('[data-mirror] .mirror-art').forEach(img=>{const copy=img.cloneNode();copy.alt=img.closest('button').getAttribute('aria-label');tray.append(copy);});stage.append(tray);
  let busy=false,epoch=0;const idleWaiters=new Set(),animations=new Set(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function sync(s){const isAssembly=s.stage==='assembly';stage.classList.toggle('layered-assembly',isAssembly);studyWall.hidden=!isAssembly;assembly.hidden=tray.hidden=!isAssembly;viewport.inert=isAssembly;consolePanel.inert=isAssembly;}
  function motion(el,frames,duration,delay=0){if(!el)return Promise.resolve();const a=el.animate(frames,{duration:reduced.matches?0:N.developer?.duration(duration)??duration,delay:reduced.matches?0:N.developer?.duration(delay)??delay,fill:'forwards',easing:'cubic-bezier(.22,.7,.25,1)'});animations.add(a);return a.finished.catch(()=>{});}
  function cleanup(){animations.forEach(a=>a.cancel());animations.clear();busy=false;stage.classList.remove('workbench-transition');stage.removeAttribute('aria-busy');stage.inert=false;sync(N.course.get());for(const resolve of idleWaiters)resolve();idleWaiters.clear();}
  N.course.requestEnter=async function(target,{completionConfirmed=false,manual=false}={}){
    if(manual){
      if(busy||target===N.course.get().stage||!N.course.canEnter(target,{manual:true}))return false;
      N.app.telescope.lab.darkroom.endDrag();N.mirrorDragVisual?.end();
      N.courseInteractions?.guide.hide();N.courseInteractions?.actions.hide();N.courseCompletion?.dismiss();
      return N.course.enter(target,{manual:true});
    }
    if(N.developer?.enabled){N.workbenchTransition.cancel();N.trayTransition?.cancel();return N.course.enter(target);}
    if(busy||target===N.course.get().stage||!N.course.canEnter(target))return false;
    const from=N.course.get().stage;if(from!=='mirrors'||target!=='assembly')return N.course.enter(target);
    if(!completionConfirmed)return N.courseCompletion?.requestMirrors()??false;
    N.trayTransition?.cancel();
    const token=++epoch;busy=true;stage.inert=true;stage.classList.add('workbench-transition');stage.setAttribute('aria-busy','true');
    try{
      await Promise.all([...assembly.querySelectorAll('img')].map(img=>img.decode()));if(token!==epoch)return false;
      N.app.telescope.lab.darkroom.endDrag();N.mirrorDragVisual?.end();N.courseInteractions?.guide.hide();N.courseInteractions?.actions.hide();
      await Promise.all([motion(viewport.querySelector(':scope > canvas'),[{opacity:1},{opacity:0}],180),motion(consolePanel,[{opacity:1},{opacity:0}],180)]);
      const apparatus=[['#optical-mirror-art',0],['#optical-mirror-surface',0],['#optical-round-holder-art',0],['#optical-frame-occlusion',0],['#convex-original-glass',0],['#concave-original-glass',0],['#optical-emitter-art',1],['#optical-rail-art',2]];
      const overlays=[...document.querySelectorAll('#focus-marker,#mounted-mirror-controls,#mirror-move-handle,.table-page-arrow'),...(N.courseOutlines||[]).map(entry=>entry.overlay)].filter(el=>!el.hidden&&getComputedStyle(el).display!=='none'&&el.getBoundingClientRect().width>0);
      await Promise.all([...apparatus.map(([selector,i])=>motion(document.querySelector(selector),[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(38px)'}],340,i*65)),...overlays.map(el=>motion(el,[{opacity:1},{opacity:0}],340))]);
      if(token!==epoch)return false;
      if(!N.course.enter(target))return false;
      await Promise.all([motion(studyWall,[{opacity:0,transform:'translateY(-28px) scale(1.012)'},{opacity:1,transform:'translateY(-14px) scale(1.006)'},{opacity:1,transform:'translateY(0) scale(1)'}],600),motion(table,[{opacity:0,transform:'translateY(56px) scale(1.012)'},{opacity:1,transform:'translateY(28px) scale(1.006)'},{opacity:1,transform:'translateY(0) scale(1)'}],600),motion(assembly,[{opacity:0,transform:'translateY(30px) scale(.98)'},{opacity:1,transform:'translateY(0) scale(1)'}],540),motion(tray,[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],220,540)]);
      return true;
    }catch(error){console.error('Workbench transition failed',error);return false;}finally{if(token===epoch)cleanup();}
  };
  N.workbenchTransition={whenIdle(){return busy?new Promise(resolve=>idleWaiters.add(resolve)):Promise.resolve();},cancel(){++epoch;cleanup();},get busy(){return busy;}};
  N.course.subscribe(s=>{sync(s);if(busy&&s.stage!=='mirrors'&&s.stage!=='assembly'){++epoch;cleanup();}});sync(N.course.get());
  window.addEventListener('pagehide',()=>{++epoch;cleanup();});
})(window.Newton);
