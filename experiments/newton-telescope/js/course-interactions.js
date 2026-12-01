/* Host adapter: the Newton task cards consume actual course state and DOM anchors. */
(function(N){
 'use strict';
 const $=s=>document.querySelector(s),course=N.course;
 const stage=$('.observatory'),tray=$('.mirror-selector');
 const progress=new NewtonStepper($('#course-progress'),{onRequest:id=>course.requestEnter(id,{manual:true})});
 const restart=document.createElement('button');restart.type='button';restart.id='restart-course';restart.className='course-restart';restart.textContent='重新开始实验';stage.append(restart);
 restart.addEventListener('click',()=>{
  stage.dispatchEvent(new Event('newton-course-restart'));
  course.restart();
 });
 const disconnect=connectNewtonProgress({course,view:progress,manualNavigation:true});
 const gesture=new ExperimentHints.GestureHint(),nameBubble=new ExperimentHints.NameBubble();
 let tipTarget=null;
 // Reflectors, lenses and the carriage share one public NameBubble instance.
 const bubble={show(options){if(options.target.matches('[data-mirror],[data-table-lens]'))return;this.hide();tipTarget=options.target;tipTarget.dataset.specimenTip='true';nameBubble.show(options);},hide(target){if(target&&target!==tipTarget)return;if(tipTarget)delete tipTarget.dataset.specimenTip;tipTarget=null;nameBubble.hide();}};
 const anchor=document.createElement('span');anchor.id='mirror-guide-anchor';anchor.setAttribute('aria-hidden','true');$('#mirror-workspace').append(anchor);
 const names={plane:'平面镜',concave:'凹面镜',convex:'凸面镜'};
 const abort=new AbortController(),on=(el,event,fn)=>el.addEventListener(event,fn,{signal:abort.signal});
 let timer=0,interacting=false,dismissed=false,acknowledged=false,lastStage='',lastReset=course.resetVersion,lastSeen=0;
 const installationTip=new ExperimentUI.OperationTip(stage,{
  target:tray,icon:'drag',spotlight:'newton-install-specimen',
  spotlightBounds(target){
   const rects=[...target.querySelectorAll(':is([data-mirror],[data-table-lens]) :is(img,span)')]
    .map(el=>el.getBoundingClientRect()).filter(rect=>rect.width&&rect.height);
   if(!rects.length)return target.getBoundingClientRect();
   return {
    left:Math.min(...rects.map(rect=>rect.left)),right:Math.max(...rects.map(rect=>rect.right)),
    top:Math.min(...rects.map(rect=>rect.top)),bottom:Math.max(...rects.map(rect=>rect.bottom)),
    padding:16*stage.getBoundingClientRect().width/1920,
   };
  },
  spotlightDecoration(root){
   root.classList.add('newton-install-gesture');
   const specimen=$('[data-mirror="'+(course.get().mirrorSelection||'concave')+'"]');
   gesture.show({target:specimen,destination:anchor,mode:'drag',iconId:'grab',root,showLabel:false});
   return ()=>{
    gesture.hide();
    root.classList.remove('newton-install-gesture');
   };
  },
  onAcknowledge(){acknowledged=true;stopGuide();},
 });
 function stopGuide(){clearTimeout(timer);installationTip.hide();}
 function stop(){stopGuide();bubble.hide();}
 function canGuide(){
  const s=course.get();
  return s.stage==='mirrors'&&!s.seen.length&&!s.mirrorMounted&&!s.lens&&
   !stage.inert&&!N.stageObjective?.pending&&!N.trayTransition?.busy&&
   !N.mirrorDragVisual?.active&&!interacting&&!dismissed&&!acknowledged;
 }
 function schedule(){
  clearTimeout(timer);
  if(!canGuide())return;
  timer=setTimeout(()=>{
   if(!canGuide())return;
   bubble.hide();
   installationTip.show('按住镜片，拖到导轨上');
  },700);
 }
 on(stage,'newton-course-restart',()=>{
  clearTimeout(timer);
  installationTip.resetSpotlight();
  acknowledged=false;
 });
 on($('#course-progress'),'newton-objective-stored',schedule);
 function describe(el){
  const s=course.get();if(N.trayTransition?.busy||s.stage!=='mirrors'||interacting||el.disabled)return;
  if(!el.dataset.mirror&&!s.mirrorMounted&&!s.lens)return;
  const text=el.dataset.mirror?names[el.dataset.mirror]:document.querySelector('.observatory').dataset.trayPage==='lenses'?(s.lens?(s.lens==='concave'?'凹透镜':'凸透镜'):'透镜圆环镜座'):(s.mirrorMounted?names[s.mirror]:'镜片夹具');
  bubble.show({target:el,text});
 }
 function restoreTip(){if(interacting||course.get().stage!=='mirrors')return;if(N.tableSpecimens?.describeSelection())return;const selected=course.get().mirrorSelection;if(selected)describe($('[data-mirror="'+selected+'"]'));}
 const arrows=document.createElement('div');arrows.id='mirror-move-handle';arrows.hidden=true;arrows.setAttribute('role','group');arrows.setAttribute('aria-label','左右拖动镜片夹具');arrows.innerHTML='<button type="button" class="clamp-arrow clamp-arrow-left" aria-label="拖动夹具左侧箭头"><img src="assets/arrow-options/gold-left.png" alt="" draggable="false"></button><button type="button" class="clamp-arrow clamp-arrow-right" aria-label="拖动夹具右侧箭头"><img src="assets/arrow-options/gold-left.png" alt="" draggable="false"></button>';$('#mirror-workspace').append(arrows);
 const targets=[...document.querySelectorAll('[data-mirror]'),$('#rail-carriage'),$('#mirror-drop-slot')];
 targets.forEach(el=>{
  on(el,'pointerenter',e=>{if(e.pointerType!=='touch')describe(el);});
  on(el,'pointerleave',()=>{if(document.activeElement!==el){bubble.hide(el);restoreTip();}});
  on(el,'focus',()=>describe(el));on(el,'blur',()=>{bubble.hide(el);restoreTip();});
  if(el.dataset.mirror)on(el,'click',()=>queueMicrotask(()=>describe(el)));
  on(el,'pointerdown',()=>{interacting=true;stop();});
 });
 on($('#rail-carriage'),'click',()=>{course.clearMirrorSelection();const s=course.get();arrows.hidden=!s.mirrorMounted&&!s.lens;bubble.hide();});
 on(arrows,'pointerdown',()=>{interacting=true;stop();});
 on(arrows,'keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();course.setMirrorPosition(course.get().mirrorPosition+(e.key==='ArrowLeft'?-.1:.1));}});
 on(document,'pointerdown',e=>{if(!e.target.closest('#rail-carriage,#mirror-move-handle,#mounted-mirror-controls'))arrows.hidden=true;if(e.target.closest('[data-table-lens]')){interacting=true;stop();}});
 on(document,'dragstart',()=>{interacting=true;stop();});
 const release=()=>{interacting=false;schedule();};
 for(const event of ['pointerup','pointercancel','dragend'])on(document,event,release);
 on(document,'keydown',e=>{if(e.key==='Escape'){dismissed=true;arrows.hidden=true;stop();}});
 const unsubscribe=course.subscribe(s=>{
  bubble.hide();if(N.trayTransition?.busy||s.stage!=='mirrors'||!s.mirrorMounted&&!s.lens||s.seen.length===0&&lastSeen>0)arrows.hidden=true;
  if(s.stage!==lastStage||course.resetVersion!==lastReset){dismissed=false;interacting=false;stop();}
  lastReset=course.resetVersion;
  if(s.mirrorMounted||s.lens)acknowledged=true;
  if(N.trayTransition?.busy||s.stage!=='mirrors'||s.seen.length||s.mirrorMounted||s.lens)stop();else schedule();
  lastStage=s.stage;lastSeen=s.seen.length;
  if(s.stage==='mirrors'&&s.mirrorSelection)queueMicrotask(()=>{const latest=course.get();if(latest.stage==='mirrors'&&latest.mirrorSelection===s.mirrorSelection)describe($('[data-mirror="'+s.mirrorSelection+'"]'));});
 });
 lastStage=course.get().stage;schedule();
 on(window,'pagehide',()=>{stop();abort.abort();unsubscribe();disconnect();progress.destroy();nameBubble.destroy();installationTip.destroy();});
 N.courseInteractions={progress,guide:{hide:stopGuide},bubble,restoreTip};
})(window.Newton);
