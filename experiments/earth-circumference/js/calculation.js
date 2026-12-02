import { mountCalculationDistance } from './calculation-distance.js';
export function mountCalculation(scene){
 const panel=document.createElement('section');panel.className='calculation-panel simple-calculation';panel.hidden=true;
 panel.innerHTML=`<h2>计算地球周长</h2>
 <div class="calculation-inputs"><span>杆长 <var>L</var> <b data-rod-value>—</b></span><span>影长 <var>s</var> <b data-shadow-value>—</b></span></div>
 <ol class="calculation-steps">
 <li data-step="angle"><button type="button" data-angle><span class="calculation-step-title"><i>1</i><span>正午夹角 <var>θ</var></span></span><span class="angle-equation"><span><var>θ</var> =</span><strong>—</strong></span><span class="central-equation">球心角 <var>θ</var> <b data-central-value>—</b></span></button></li>
 <li data-step="distance"><button type="button" id="meridian-distance"><span class="calculation-step-title"><i>2</i> 沿经线测量距离</span><span class="distance-equation"><span>同经线距离 <var>d</var></span><strong>点击测距</strong></span></button></li>
 <li data-step="formula"><button type="button" data-calculate><span class="calculation-step-title"><i>3</i> 计算地球周长</span><span class="circumference-formula" aria-live="polite"><var>C</var><span class="formula-value"><span class="formula-expression">≈ <span class="math-fraction"><span>360°</span><span data-slot="angle">θ</span></span> · <span data-slot="distance">d</span></span><output class="calculation-result"></output></span></span></button></li>
 </ol><p class="formula-tip" role="status"></p>
 `;
 scene.stage.append(panel);
 const host=document.createElement('div');
 host.className='meridian-measure-host earth-measure-soft';
 scene.stage.append(host);
 function mark(step,done){const row=q(`[data-step="${step}"]`);row.dataset.complete=String(done);row.querySelector('.calculation-step-check').innerHTML=done?'<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true" focusable="false"><path d="m2 12 3-3 5 5 9-10 3 3-12 13Z"/></svg>':'';row.querySelector('.calculation-step-check').setAttribute('aria-label',done?'已完成':'未完成');}
 function refreshValue(element){if(!matchMedia('(prefers-reduced-motion:reduce)').matches)element.animate([{opacity:.2,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:646});}
 let formulaTimers=[],angleDone=false;
 function resetFormula(){
  panel.dataset.formulaPhase='';
  q('[data-slot="angle"]').textContent='θ';
  q('[data-slot="distance"]').textContent='d';
  q('.calculation-result').textContent='';
 }
 function cancelFormula(){
  formulaTimers.forEach(clearTimeout);
  formulaTimers=[];
  if(panel.dataset.formulaPhase==='angle'||panel.dataset.formulaPhase==='distance')resetFormula();
 }
 function cancelAngle(){angleDone=false;window.dispatchEvent(new Event('cancel-angle'));panel.dataset.anglePhase='';}
 function focusStep(name){panel.dataset.activeStep=name;panel.querySelectorAll('.calculation-steps button').forEach(button=>button.classList.toggle('is-active',button.closest('li').dataset.step===name));}
 let distance=null,placeKey='',measureKey='',complete=false;
 const q=s=>panel.querySelector(s);
 panel.querySelectorAll('.calculation-step-title').forEach(title=>title.insertAdjacentHTML('beforeend','<span class="calculation-step-check" aria-label="未完成"></span>'));
 const thetaOf=record=>record.saved?Math.abs(scene.measureArc().selLat-scene.measureArc().subLat):null;
 function meridianKm(){
  const arc=scene.measureArc();
  return Math.abs(arc.selLat-arc.subLat)*Math.PI/180*arc.radiusKm;
 }
 function clearResult(){panel.dataset.nextStep='';mark('formula',false);cancelFormula();complete=false;scene.stage.dataset.calculationComplete='false';resetFormula();}
 function clearDistance(){mark('distance',false);distance=null;measure.exit();clearResult();}
 function update(){
  panel.hidden=!scene.calculating;
  if(!scene.calculating){cancelFormula();cancelAngle();measure.exit();}
  const arc=scene.measureArc(),record=scene.measurements.snapshot();
  const nextPlace=JSON.stringify([scene.observationDate,arc.selLat,arc.selLon,arc.subLat]);
  const nextMeasure=JSON.stringify([record.selected,scene.calibration.rod]);
  if(nextPlace!==placeKey){placeKey=nextPlace;clearDistance();cancelAngle();mark('angle',false);q('[data-central-value]').textContent='—';}
  if(nextMeasure!==measureKey){measureKey=nextMeasure;clearResult();cancelAngle();mark('angle',false);q('[data-central-value]').textContent='—';}
  const theta=thetaOf(record.selected);
  q('[data-angle] strong').textContent=theta===null?'—':`${theta.toFixed(2)}°`;
  q('[data-angle]').disabled=theta===null||!scene.stage.classList.contains('rods-ready');
  q('[data-rod-value]').textContent=`${scene.calibration.rod} cm`;
  q('[data-shadow-value]').textContent=record.selected.saved?`${record.selected.value.toFixed(1)} cm`:'—';
  q('#meridian-distance strong').textContent=distance===null?'—':`${distance.toFixed(0)} km`;
  mark('angle',theta!==null&&angleDone);
  q('[data-central-value]').textContent=theta===null?'—':`${theta.toFixed(2)}°`;
  q('[data-angle]').disabled=theta===null||!scene.stage.classList.contains('rods-ready');
  q('#meridian-distance').disabled=theta===null||!angleDone;
  q('[data-calculate]').disabled=distance===null||!(Number(theta?.toFixed(2))>0);
  if(scene.calculating&&theta!==null&&Number(theta.toFixed(2))<=0)q('.formula-tip').textContent='杆影角为 0，无法计算周长。';
 }
 const measure=mountCalculationDistance(scene,host,{
  onStart(){distance=null;mark('distance',false);clearResult();q('.formula-tip').textContent='';update();},
  onDone(){distance=meridianKm();mark('distance',true);panel.dataset.distanceComplete='true';update();focusStep('formula');panel.dataset.nextStep='formula';refreshValue(q('#meridian-distance strong'));}
 });
 window.addEventListener('pagehide',event=>{if(!event.persisted){cancelFormula();measure.destroy();}});
 function playCenter(){
  if(!scene.calculating||q('[data-angle]').disabled)return;
  angleDone=false;focusStep('angle');mark('angle',false);
  if(distance===null)measure.exit();
  window.dispatchEvent(new Event('show-angle'));
 }
 q('[data-angle]').addEventListener('click',playCenter);
 window.addEventListener('request-angle',playCenter);
 window.addEventListener('rods-ready',()=>{update();playCenter();});
 window.addEventListener('angle-progress',event=>{
  panel.dataset.anglePhase=event.detail.phase;
  if(event.detail.phase==='done'){
   angleDone=true;update();
   if(distance===null)startDistance();
   else focusStep(complete?'angle':'formula');
  }
 });
 function startDistance(){
  cancelFormula();focusStep('distance');panel.dataset.nextStep='';panel.dataset.distanceComplete='false';
  measure.enter();
 }
 q('#meridian-distance').addEventListener('click',startDistance);
 q('[data-calculate]').addEventListener('click',()=>{
  const angle=thetaOf(scene.measurements.snapshot().selected);if(distance===null||!(Number(angle?.toFixed(2))>0))return;
  clearResult();focusStep('formula');panel.dataset.nextStep='';
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  function later(delay,action){if(reduced)action();else formulaTimers.push(setTimeout(action,delay*1.7));}
  later(250,()=>{panel.dataset.formulaPhase='angle';q('[data-slot="angle"]').textContent=`${angle.toFixed(2)}°`;});
  later(950,()=>{panel.dataset.formulaPhase='distance';q('[data-slot="distance"]').textContent=`${distance.toFixed(0)} km`;});
  later(1650,()=>{
   formulaTimers=[];
   panel.dataset.formulaPhase='result';
   q('.calculation-result').textContent=`≈ ${(360/Number(angle.toFixed(2))*Number(distance.toFixed(0))).toFixed(0)} km`;
   mark('formula',true);complete=true;scene.stage.dataset.calculationComplete='true';window.dispatchEvent(new Event('calculation-progress'));
  });
 });
 for(const event of ['globe-frame','globe-mode-change','measurement-change'])window.addEventListener(event,update);
 update();
}
