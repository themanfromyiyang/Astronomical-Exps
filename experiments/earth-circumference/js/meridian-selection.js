import { GLOBE_CENTER } from './globe-core.js';

// Direct input and touch buttons share the same longitude preview.
export function mountMeridianSelection(scene){
 const control=document.createElement('section');control.className='meridian-selection';
 control.innerHTML=`
  <div class="meridian-stepper" role="group" aria-label="经度步进">
   <button type="button" data-longitude-step="-10" aria-label="减少 10 度">−10°</button>
   <button type="button" data-longitude-step="-1" aria-label="减少 1 度">−1°</button>
   <label class="meridian-stepper-field">
    <input data-numeric data-longitude type="text" inputmode="numeric" value="0" aria-label="经度，东正西负" aria-describedby="longitude-error" autocomplete="off" spellcheck="false">
    <span aria-hidden="true">°</span>
   </label>
   <button type="button" data-longitude-step="1" aria-label="增加 1 度">+1°</button>
   <button type="button" data-longitude-step="10" aria-label="增加 10 度">+10°</button>
   <button type="button" data-apply-meridian aria-label="确认经线">
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
     <path d="m2 12 3-3 5 5 9-10 3 3-12 13Z" fill="currentColor"/>
    </svg>
   </button>
  </div>
  <p id="longitude-error" role="status" hidden></p>`;
 const stepper=control.querySelector('.meridian-stepper');
 const globeHintTarget=document.createElement('div');
 globeHintTarget.className='globe-hint-target';
 globeHintTarget.hidden=true;
 scene.stage.append(globeHintTarget);
 function positionGlobeHint(){
  if(globeHintTarget.hidden)return;
  const {centre,radius}=scene.camera();
  const bounds=`left:${centre.x-radius}px;top:${centre.y-radius}px;width:${2*radius}px;height:${2*radius}px`;
  if(globeHintTarget.getAttribute('style')!==bounds)globeHintTarget.setAttribute('style',bounds);
 }
 function spotlightBounds(target){
  if(target!==globeHintTarget)return;
  // Both tip modes need the visible globe bounds, independent of the canvas.
  return {...target.getBoundingClientRect().toJSON(),shape:'circle'};
 }
 const hint=new window.ExperimentUI.OperationTip(scene.stage,{target:stepper,icon:'select',spotlight:true,spotlightBounds,className:'earth-pick-hint'});
 control.style.left=GLOBE_CENTER.x+"px";
 scene.stage.append(control);
 const input=control.querySelector('[data-longitude]');
 const error=control.querySelector('#longitude-error');
 const confirm=control.querySelector('[data-apply-meridian]');
 let editing=false;
 let confirmedLongitude=null;
 input.addEventListener('focus',()=>input.select());
 function clearError(){
  input.removeAttribute('aria-invalid');
  error.hidden=true;
 }
 function previewInput(){
  const value=input.value.normalize('NFKC').trim().replace(/^−/,'-');
  const longitude=Number(value);
  if(!/^[+-]?\d+$/.test(value)||Math.abs(longitude)>180){
   input.setAttribute('aria-invalid','true');
   error.textContent='请输入 −180 到 180 的整数（东正西负）';
   error.hidden=false;
   confirm.disabled=true;
   return;
  }
  clearError();
  if(input.value!==value){
   const start=input.selectionStart,end=input.selectionEnd;
   input.value=value;
   input.setSelectionRange(start,end);
  }
  if(!scene.pickingMeridian&&longitude===confirmedLongitude)return;
  editing=true;
  scene.previewMeridian(longitude);
  editing=false;
 }
 input.addEventListener('input',event=>{
  if(!event.isComposing)previewInput();
 });
 input.addEventListener('compositionend',previewInput);
 input.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!confirm.disabled)confirm.click();
 });
 for(const button of control.querySelectorAll('[data-longitude-step]'))button.addEventListener('click',()=>scene.previewMeridian(scene.selectedMeridian+Number(button.dataset.longitudeStep)));
 confirm.addEventListener('click',()=>scene.setMeridian(scene.selectedMeridian));
 function update(event){
  control.hidden=scene.measuring;
  const longitude=scene.selectedMeridian;
  input.disabled=scene.meridianAligning;
  if(!editing){
   input.value=String(longitude);
   clearError();
  }
  for(const button of control.querySelectorAll('[data-longitude-step]'))button.disabled=scene.meridianAligning||(longitude<=-180&&Number(button.dataset.longitudeStep)<0)||(longitude>=180&&Number(button.dataset.longitudeStep)>0);
  if(scene.pickingMeridian&&longitude===confirmedLongitude)scene.restoreConfirmedMeridian();
  if(scene.stage.dataset.meridianState==='confirmed')confirmedLongitude=longitude;
  confirm.disabled=scene.meridianAligning||longitude===confirmedLongitude;
  if(event?.detail?.fromGlobe){
   input.focus({preventScroll:true});
   input.select();
  }
  const showHint=!scene.meridianAligning&&!scene.measuring&&
   scene.stage.dataset.viewMode!=='orbit'&&!scene.stage.classList.contains('has-selection');
  globeHintTarget.hidden=!showHint||scene.pickingMeridian;
  if(!showHint)hint.hide();
  else if(scene.pickingMeridian)hint.show('选择经度，确认经线');
  else {
   positionGlobeHint();
   hint.show('点击选择观测点纬度',globeHintTarget);
  }
  scene.canvas.setAttribute('aria-label',scene.pickingMeridian?'点按地球预选经线，随后确认':'点击所选经线，选择观测点纬度');
 }
 for(const event of ['globe-mode-change','meridian-selection-change','view-mode-change'])window.addEventListener(event,update);
 window.addEventListener('globe-frame',positionGlobeHint);
 scene.stage.querySelector('[data-view-mode-button="earth"]').click();
 scene.beginMeridianSelection();update();
}
