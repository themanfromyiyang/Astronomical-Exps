import { mountShadowMeasurement } from './shadow-measurement.js';
// Keep the ground contact point at the horizontal center of the sand.
const GROUND_Y = 355;
const ROD_X = 330;
const ROD_WIDTH = 150 * 71 / 794;
const MAX_ROD_LENGTH = 100;

export function mountObservation(scene){
 const panel=document.createElement('section');panel.className='observation-panel';panel.hidden=true;
 const rodCaption='<span class="brand-quantity-caption"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 6h3v5h2V6h3v3h2V6h3v5h2V6h5v12H2z"/></svg><span>杆长 <var>L</var></span></span>';
 panel.innerHTML=`<h2 class="observation-heading">观测杆与阳光夹角</h2>
 <div class="observation-viewport style-soft"><svg class="site-scene" viewBox="0 0 660 400" role="group" aria-label="正午杆与阳光夹角">
 <defs><clipPath id="site-light-clip"><rect x="0" y="0" width="660" height="400"/></clipPath></defs>
 <image id="site-background" href="./assets/scene-dry.png" width="660" height="400" preserveAspectRatio="xMidYMax slice"/>
 <g id="site-solar-rays" clip-path="url(#site-light-clip)" aria-hidden="true">${Array.from({length:19},()=>'<path class="site-solar-ray"/>').join('')}</g>
 <g id="site-geometry"><path id="site-shadow" stroke="#282b36" stroke-width="12" stroke-linecap="butt" opacity=".85"/>
 <image id="site-pole" href="./assets/scene-pole.png" preserveAspectRatio="none"/>
 <g class="measurement-explanation"><path id="site-ray" stroke="#fff4c8" stroke-width="3" stroke-dasharray="8 4" fill="none"/>
 <circle id="site-sun" r="19" fill="#fff1b7"/>
 <path id="altitude-arc" stroke="#fff4ca" stroke-width="3" fill="none"/>
 <text id="altitude-label" class="local-label" x="26" y="51" text-anchor="start"><tspan class="math-variable">θ</tspan><tspan data-local-angle></tspan></text><text id="shadow-result" class="local-label" y="386" text-anchor="middle"/></g>
 <text id="rod-label" class="local-label" x="634" y="51" text-anchor="end"><tspan class="math-variable">L</tspan><tspan data-local-rod> = 100 cm</tspan></text>
 <circle cx="${ROD_X}" cy="${GROUND_Y}" r="4" fill="#fff4cb"/></g></svg><div class="subsolar-zero-note" hidden>太阳直射点：正午影长为0</div>
 <div class="measure-entry-hint" role="note"><span>点击右上角尺子</span><b>开始测量影长</b></div></div>
 <div class="observation-footer"><div class="rod-length-control brand-quantity-group">
  <button class="brand-action brand-action--icon-only" type="button" data-rod-decrease aria-label="缩短杆长">−</button>
  <label class="rod-length-bar brand-quantity">
   <span class="brand-quantity-face">${rodCaption}<output data-rod-value>100 cm</output></span>
   <span class="brand-quantity-face brand-quantity-fill" aria-hidden="true">${rodCaption}<span data-rod-fill-value>100 cm</span></span>
   <input type="range" min="10" max="${MAX_ROD_LENGTH}" step="10" value="${MAX_ROD_LENGTH}" data-rod-range aria-label="杆长，10 到 100 厘米">
  </label>
  <button class="brand-action brand-action--icon-only" type="button" data-rod-increase aria-label="增长杆长">＋</button>
 </div></div>`;
 const globeRod=document.createElementNS('http://www.w3.org/2000/svg','svg');
 globeRod.classList.add('observation-globe-rod');
 globeRod.setAttribute('viewBox','0 0 1600 900');
 globeRod.setAttribute('aria-hidden','true');
 globeRod.innerHTML='<path class="observation-rod-shadow"/><path class="observation-rod-ray"/><path class="observation-rod-stem"/><path class="observation-rod-angle"/>';
 const [globeShadow,globeRay,globeStem,globeAngle]=globeRod.children;
 scene.stage.append(globeRod,panel);
 const q=s=>panel.querySelector(s);
 function paintGlobeRod(visible,arc,latitude,theta){
  globeRod.style.display=visible?'':'none';
  if(!visible)return 1;
  const cam=scene.camera();
  const point=scene.projectLatLon(latitude,arc.selLon);
  const [nx,ny]=point.normal;
  const sun=scene.sun;
  const cosine=point.normal.reduce((sum,component,i)=>sum+component*sun[i],0);
  // Project the tangent component pointing away from the sun.
  const dx=nx*cosine-sun[0],dy=ny*cosine-sun[1];
  const direction=Math.sign(dx)||1;
  const baseX=cam.centre.x+nx*cam.radius,baseY=cam.centre.y-ny*cam.radius;
  const magnification=scene.measuring&&!scene.calculating?1.3:1;
  const height=scene.calibration.rod*.58*magnification;
  const shadowScale=cosine>0?Math.min(height/cosine,120*magnification):0;
  globeRod.style.visibility=point.visible?'visible':'hidden';
  const tipX=baseX+nx*height,tipY=baseY-ny*height;
  globeStem.setAttribute('d','M'+baseX+' '+baseY+'L'+tipX+' '+tipY);
  globeShadow.setAttribute('d',shadowScale?
   'M'+baseX+' '+baseY+'l'+(dx*shadowScale)+' '+(-dy*shadowScale):'');
  const sunLength=Math.hypot(sun[0],sun[1]);
  const hasRay=theta<90&&cosine>0&&sunLength>1e-6;
  const rayX=-sun[0]/sunLength,rayY=sun[1]/sunLength;
  const rayLength=Math.max(34,height*1.15);
  globeRay.setAttribute('d',hasRay?
   'M'+(tipX-rayX*rayLength)+' '+(tipY-rayY*rayLength)+'L'+(tipX+rayX*rayLength*.76)+' '+(tipY+rayY*rayLength*.76):'');
  const rodLength=Math.hypot(nx,ny);
  const sweep=Math.atan2(-nx*rayY-ny*rayX,-nx*rayX+ny*rayY);
  const radius=Math.min(22,height*rodLength*.65);
  const hasAngle=hasRay&&theta>=.05&&Math.abs(sweep)>=.035&&radius>=4;
  globeAngle.setAttribute('d',hasAngle?
   'M'+(tipX-nx/rodLength*radius)+' '+(tipY+ny/rodLength*radius)+
   'A'+radius+' '+radius+' 0 0 '+Number(sweep>0)+' '+(tipX+rayX*radius)+' '+(tipY+rayY*radius):'');
  return direction;
 }
 const solarRayPaths=[...panel.querySelectorAll('.site-solar-ray')];
 const measurement=mountShadowMeasurement(panel);scene.measurements=measurement;scene.calibration={rod:100,ground:100};
 function setRodLength(value){
  const next=Math.max(10,Math.min(MAX_ROD_LENGTH,Math.round(Number(value)/10)*10));
  if(next===scene.calibration.rod)return;
  scene.calibration.rod=next;
  const range=q('[data-rod-range]');
  range.value=String(next);
  range.parentElement.style.setProperty('--fill',`${100*(next-range.min)/(range.max-range.min)}%`);
  q('[data-rod-value]').textContent=`${next} cm`;
  q('[data-rod-fill-value]').textContent=`${next} cm`;
  q('[data-rod-decrease]').disabled=next<=10;
  q('[data-rod-increase]').disabled=next>=MAX_ROD_LENGTH;
  measurement.clearSelected();
  update();
 }
 let selected='selected',revealKey='',revealAnimations=[];
 function paintSolarRays(altitude,direction,day){
  const group=q('#site-solar-rays');
  group.style.display=day?'':'none';
  const art=q('.site-scene');
  art.dataset.solarRayAltitude=day?altitude.toFixed(2):'';
  if(!day)return;
  const angle=altitude*Math.PI/180;
  const ux=direction*Math.cos(angle),uy=Math.sin(angle);
  const px=-uy,py=ux;
  const centre={x:330,y:195};
  const spacing=42,span=760;
  solarRayPaths.forEach((path,index)=>{
   const offset=(index-(solarRayPaths.length-1)/2)*spacing;
   const sx=centre.x-ux*span/2+px*offset,sy=centre.y-uy*span/2+py*offset;
   const ex=centre.x+ux*span/2+px*offset,ey=centre.y+uy*span/2+py*offset;
   path.setAttribute('d',`M${sx.toFixed(2)} ${sy.toFixed(2)}L${ex.toFixed(2)} ${ey.toFixed(2)}`);
  });
 }
 function update(){
 const visible=scene.measuring&&!scene.calculating;
 panel.hidden=false;panel.inert=!visible;panel.setAttribute('aria-hidden',String(!visible));
 if(!visible){
  paintGlobeRod(false);
  measurement.suspend();return;
 }
 panel.dataset.site=selected;
 q('.subsolar-zero-note').hidden=selected!=='subsolar';
 q('.rod-length-control').hidden=selected!=='selected';
 const a=scene.measureArc(),lat=selected==='selected'?a.selLat:a.subLat;
 const delta=Math.abs(lat-a.subLat),alt=90-delta,day=alt>0;
 const ratio=day?Math.tan(delta*Math.PI/180):0;
 const direction=selected==='selected'?paintGlobeRod(true,a,lat,delta):1;
 const rod=scene.calibration.rod;
 // Fit the longest available rod and its shadow for this latitude once, so
 // adjusting the rod does not change scale, ground contact, or thickness.
 const pxPerCm=Math.min(1.5, (ROD_X-28)/(MAX_ROD_LENGTH*Math.max(ratio,1)));
 const h=rod*pxPerCm,s=h*ratio,tip=ROD_X+direction*s,top=GROUND_Y-h;
 const saved=measurement.snapshot().selected;
 const measured=selected==='selected'&&saved.saved&&day;
 const measuredShadow=measured?saved.value*pxPerCm:s;
 const measuredTip=ROD_X+direction*measuredShadow;
 paintSolarRays(alt,direction,day);
 panel.classList.toggle('has-shadow-result',measured);
 const art=q('.site-scene');
 art.classList.toggle('is-revealed',measured);
 const rayLength=Math.hypot(measuredShadow,h)||1;
 const sx=ROD_X-direction*measuredShadow/rayLength*110,sy=top-h/rayLength*110;
 q('#site-background').setAttribute('href',selected==='selected'?'./assets/scene-open.png':'./assets/scene-dry.png');
 const pole=q('#site-pole');
 pole.setAttribute('x',ROD_X-ROD_WIDTH/2);
 pole.setAttribute('y',top);
 pole.setAttribute('width',ROD_WIDTH);
 pole.setAttribute('height',h);
 q('[data-local-rod]').textContent=` = ${rod.toFixed(0)} cm`;
 q('#site-shadow').style.visibility=day?'visible':'hidden';
 q('#site-shadow').setAttribute('d',day?`M${ROD_X} ${GROUND_Y}H${tip}`:'');
 q('#site-ray').setAttribute('pathLength','1');
 q('#site-ray').setAttribute('d',measured?`M${sx} ${sy}L${measuredTip} ${GROUND_Y}`:'');
 q('#site-sun').setAttribute('cx',sx);q('#site-sun').setAttribute('cy',sy);
 const start=Math.PI/2,end=Math.atan2(h,direction*measuredShadow);
 const r=Math.min(48,h*.45);
 const path=measured?Array.from({length:25},(_,i)=>{const t=start+(end-start)*i/24;return `${i?'L':'M'}${ROD_X+Math.cos(t)*r} ${top+Math.sin(t)*r}`;}).join(' '):'';
 q('#altitude-arc').setAttribute('pathLength','1');
 q('#altitude-arc').setAttribute('d',path);
 q('[data-local-angle]').textContent=measured?` = ${delta.toFixed(1)}°`:'';
 const nextReveal=[lat,a.subLat,rod,selected].join(',');
 if(measured&&nextReveal!==revealKey){
  revealKey=nextReveal;revealAnimations.forEach(animation=>animation.cancel());revealAnimations=[];
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
   revealAnimations.push(q('#altitude-arc').animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:600}));
   revealAnimations.push(q('#altitude-label').animate([{opacity:.2},{opacity:1}],{duration:600}));
  }
 }

 q('#shadow-result').setAttribute('x',(ROD_X+measuredTip)/2);
 q('#shadow-result').textContent=measured?`${saved.value.toFixed(1)} cm`:'';
 q('.measure-entry-hint').hidden=day;
 q('.measure-entry-hint').textContent=day?'':'太阳在地平线以下，请返回选择有正午日照的位置';
 q('.site-scene').dataset.altitude=alt;q('.site-scene').dataset.shadowTip=tip;q('.site-scene').dataset.pxPerCm=pxPerCm;
 if(!visible||selected!=='selected')paintGlobeRod(false);
 measurement.setContext({site:selected,key:[a.selLat,a.selLon,a.subLat,scene.phase,scene.observationDate,rod].join(','),pxPerCm,direction,shadow:rod*Math.tan(Math.abs(a.selLat-a.subLat)*Math.PI/180),canMeasure:Math.abs(a.selLat-a.subLat)<90,reason:'太阳在地平线以下，暂无日照杆影'});
 }
 q('[data-rod-range]').addEventListener('input',event=>setRodLength(event.target.value));
 q('[data-rod-decrease]').addEventListener('click',()=>setRodLength(scene.calibration.rod-10));
 q('[data-rod-increase]').addEventListener('click',()=>setRodLength(scene.calibration.rod+10));
 q('[data-rod-decrease]').disabled=scene.calibration.rod<=10;
 q('[data-rod-increase]').disabled=scene.calibration.rod>=MAX_ROD_LENGTH;
 window.addEventListener('open-observation',event=>{
  selected=event.detail?.site==='subsolar'?'subsolar':'selected';
  scene.enterMeasure();update();
 });
 document.querySelector('.geo-subsolar')?.addEventListener('click',event=>{
  if(!scene.stage.classList.contains('has-selection')||scene.stage.classList.contains('aligning-point')||scene.calculating)return;
  if(!scene.measuring&&!scene.stage.classList.contains('at-local-noon'))return;
  event.stopPropagation();
  window.dispatchEvent(new CustomEvent('open-observation',{detail:{site:'subsolar'}}));
 });
 document.querySelector('.geo-selected')?.addEventListener('click',event=>{
  if(!scene.measuring||scene.calculating)return;
  event.stopPropagation();
  window.dispatchEvent(new CustomEvent('open-observation',{detail:{site:'selected'}}));
 });
 window.addEventListener('measurement-change',update);window.addEventListener('globe-frame',update);window.addEventListener('globe-mode-change',update);window.addEventListener('view-mode-change',update);update();
}
