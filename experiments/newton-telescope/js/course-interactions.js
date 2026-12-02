/* Host adapter: the Newton task cards consume actual course state and DOM anchors. */
(function(N){
 'use strict';
 const $=s=>document.querySelector(s),course=N.course;
 const stage=$('.observatory'),tray=$('.mirror-selector');
 const progress=new NewtonStepper($('#course-progress'),{onRequest:id=>course.requestEnter(id,{manual:true})});
 const disconnect=connectNewtonProgress({course,view:progress,manualNavigation:true});
 const gesture=new ExperimentHints.GestureHint();
 const actionTip=new ExperimentUI.OperationTip(stage,{className:'newton-mount-tip'});
 let actionTarget=null;
 const actions={
  show(target){actionTarget=target;actionTip.show(target.getAttribute('aria-label'),target);},
  hide(target){if(target&&target!==actionTarget)return;actionTarget=null;actionTip.hide();}
 };
 const anchor=document.createElement('span');anchor.id='mirror-guide-anchor';anchor.setAttribute('aria-hidden','true');$('#mirror-workspace').append(anchor);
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
 function stop(){stopGuide();actions.hide();}
 function canGuide(){
  const s=course.get();
  return s.stage==='mirrors'&&!s.seen.length&&!s.mirrorMounted&&!s.lens&&
   !stage.inert&&N.stageObjective&&!N.stageObjective.pending&&!N.trayTransition?.busy&&
   !N.mirrorDragVisual?.active&&!interacting&&!dismissed&&!acknowledged;
 }
 function schedule(){
  clearTimeout(timer);
  if(!canGuide())return;
  timer=setTimeout(()=>{
   if(!canGuide())return;
   actions.hide();
   installationTip.show('按住镜片，拖到导轨上');
  },700);
 }
 on($('#course-progress'),'newton-objective-stored',schedule);
 const arrows=document.createElement('div');arrows.id='mirror-move-handle';arrows.hidden=true;arrows.setAttribute('role','group');arrows.setAttribute('aria-label','左右拖动镜片夹具');arrows.innerHTML='<button type="button" class="clamp-arrow clamp-arrow-left" aria-label="拖动夹具左侧箭头"><img src="assets/arrow-options/gold-left.png" alt="" draggable="false"></button><button type="button" class="clamp-arrow clamp-arrow-right" aria-label="拖动夹具右侧箭头"><img src="assets/arrow-options/gold-left.png" alt="" draggable="false"></button>';$('#mirror-workspace').append(arrows);
 const targets=[...document.querySelectorAll('[data-mirror]'),$('#rail-carriage'),$('#mirror-drop-slot')];
 targets.forEach(el=>{
  on(el,'pointerdown',()=>{interacting=true;stop();});
 });
 on($('#rail-carriage'),'click',()=>{course.clearMirrorSelection();const s=course.get();arrows.hidden=!s.mirrorMounted&&!s.lens;actions.hide();});
 on(arrows,'pointerdown',()=>{interacting=true;stop();});
 on(arrows,'keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();course.setMirrorPosition(course.get().mirrorPosition+(e.key==='ArrowLeft'?-.1:.1));}});
 on(document,'pointerdown',e=>{if(!e.target.closest('#rail-carriage,#mirror-move-handle,#mounted-mirror-controls'))arrows.hidden=true;if(e.target.closest('[data-table-lens]')){interacting=true;stop();}});
 on(document,'dragstart',()=>{interacting=true;stop();});
 const release=()=>{interacting=false;schedule();};
 for(const event of ['pointerup','pointercancel','dragend'])on(document,event,release);
 on(document,'keydown',e=>{if(e.key==='Escape'){dismissed=true;arrows.hidden=true;stop();}});
 const unsubscribe=course.subscribe(s=>{
  if(s.stage!=='mirrors')actions.hide();
  if(N.trayTransition?.busy||s.stage!=='mirrors'||!s.mirrorMounted&&!s.lens||s.seen.length===0&&lastSeen>0)arrows.hidden=true;
  if(s.stage!==lastStage||course.resetVersion!==lastReset){dismissed=false;interacting=false;stop();}
  lastReset=course.resetVersion;
  if(s.mirrorMounted||s.lens)acknowledged=true;
  if(N.trayTransition?.busy||s.stage!=='mirrors'||s.seen.length||s.mirrorMounted||s.lens)stop();else schedule();
  lastStage=s.stage;lastSeen=s.seen.length;
 });
 lastStage=course.get().stage;schedule();
 on(window,'pagehide',()=>{stop();abort.abort();unsubscribe();disconnect();progress.destroy();actionTip.destroy();installationTip.destroy();});
 N.courseInteractions={progress,guide:{hide:stopGuide},actions};
})(window.Newton);
