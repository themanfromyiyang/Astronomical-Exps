import {loadRocketSilhouette} from './rocket-silhouette.js';
import {decorateReplayButton} from './replay-icon.js';
import {STAGING_PLANS as PLANS,sampleStaging} from './staging-model.js';
import {comparisonFlight,comparisonFrame,comparisonHeightY,comparisonRange,COMPARISON_BOTTOM,COMPARISON_TOP} from './comparison-flight.js?v=scrolling-window';
import {ALTITUDE_INK,altitudeLine,drawAltitudeGrid,drawAltitudeFlight,drawAltitudeGuides} from './altitude-chart.js?v=readable-axis';
const AXIS_LEFT=94;
const HEIGHT_FILLS=['#c1d3e4','#e0c9c6','#c8d8db'];
const backdrop=new Image();
const launchPad=new Image();
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const maximumSpeeds=PLANS.map((_,index)=>sampleStaging(index,1).dv);
const conditions=PLANS.map((_,i)=>{
 const {dryTotal,fuelTotal}=sampleStaging(i,0);
 return `自重 ${dryTotal} t · 燃料 ${fuelTotal} t`;
});
const heightText=(height,complete)=>`${complete?'最终高度':'当前高度'} ${Math.round(height)} 示意格`;

function drawPreview(c,panel,height,launched,color){
 const {x,y,width,height:boxHeight}=panel;
 c.save();
 c.beginPath();
 c.roundRect(x,y,width,boxHeight,12);
 c.clip();
 c.fillStyle='#14263a';
 c.fillRect(x,y,width,boxHeight);
 const altitude=reducedMotion.matches?(height>=85?100:height>=30?30:height>=6?6:0):height;
 const skyOpacity=launched&&backdrop.naturalWidth?Math.min(1,altitude/4):0;
 if(launchPad.naturalWidth&&skyOpacity<1){
  const scale=Math.max(width/launchPad.naturalWidth,boxHeight/launchPad.naturalHeight);
  const imageWidth=launchPad.naturalWidth*scale, imageHeight=launchPad.naturalHeight*scale;
  c.drawImage(launchPad,x+(width-imageWidth)/2,y+boxHeight-imageHeight,imageWidth,imageHeight);
 }
 if(skyOpacity>0){
  // Pan the same sky plate upward throughout the climb, revealing the horizon first.
  const sourceHeight=backdrop.naturalHeight*.35;
  const sourceWidth=sourceHeight*width/boxHeight;
  const sourceTop=.55-.39*Math.min(1,altitude/100);
  c.globalAlpha=skyOpacity;
  c.drawImage(backdrop,(backdrop.naturalWidth-sourceWidth)/2,sourceTop*backdrop.naturalHeight,
   sourceWidth,sourceHeight,x,y,width,boxHeight);
  c.globalAlpha=1;
 }
 c.fillStyle='#0d1c2d88';
 c.fillRect(x,y,width,boxHeight);
 c.strokeStyle=color;
 c.lineWidth=2;
 c.stroke();
 c.restore();
}

function drawSpeedReadout(c,panel,speed,accent,font){
 const {x,y,width}=panel;
 const center=y+22;
 c.save();
 c.beginPath();
 c.roundRect(x,y,width,44,[12,12,0,0]);
 c.fillStyle='#142533';
 c.fill();
 c.textBaseline='middle';
 c.textAlign='left';
 c.font=font(24);
 c.fillStyle='#d6e1e9';
 c.fillText('最大速度',x+14,center);
 c.textAlign='right';
 c.font=font(14,300);
 const units='km/s';
 const right=x+width-14;
 const unitsWidth=c.measureText(units).width;
 c.fillText(units,right,center);
 c.font=font(36,500);
 c.fillStyle=accent;
 c.fillText(speed.toFixed(2),right-unitsWidth-8,center);
 c.restore();
}

function drawResult(c,x,y,height,color,fill,font){
 c.save();
 c.font=font(36,500);
 const text=String(Math.round(height));
 const width=Math.max(68,c.measureText(text).width+20);
 c.textAlign='center';
 c.textBaseline='middle';
 c.beginPath();
 c.roundRect(x-width/2,y-63,width,44,22);
 c.fillStyle=fill;
 c.fill();
 c.strokeStyle=color;
 c.lineWidth=1;
 c.stroke();
 c.fillStyle='#152d37';
 c.fillText(text,x,y-41);
 for(const [radius,paint] of [[20,color+'23'],[12,color],[8,'#152d37'],[6,fill]]){
  c.beginPath();
  c.arc(x,y,radius,0,Math.PI*2);
  c.fillStyle=paint;
  c.fill();
 }
 c.restore();
}

export function drawStagingComparison(c,lesson){
 const {heights}=comparisonFlight(lesson);
 // The canvas object is fitted inside the 1600 x 900 scene, which scales 1.2x at 1920.
 const {canvas}=c;
 const referenceScale=1.2*Math.min(canvas.clientWidth/canvas.width,canvas.clientHeight/canvas.height);
 const font=(size,weight=400)=>`${weight} ${size/referenceScale}px "Alibaba PuHuiTi 3",sans-serif`;
 const range=comparisonRange(heights);
 const yAt=height=>comparisonHeightY(height,range);
 const launched=lesson.running||lesson.progress>0||lesson.complete;
 c.save();
 drawAltitudeGrid(c,{left:AXIS_LEFT,right:1438,top:COMPARISON_TOP,ground:COMPARISON_BOTTOM,
  ...range,interval:5,yAt,axisFont:font(14,300),tickFont:font(24),title:'相对高度（示意格）'});
 if(lesson.complete){
  PLANS.forEach((plan,index)=>{
   const {x}=comparisonFrame(index);
   drawAltitudeGuides(c,AXIS_LEFT,COMPARISON_BOTTOM,x,yAt(heights[index]),plan.color);
  });
 }
 const triple=lesson.lessons[2];
 const samples=lesson.samples();
 const detached=samples[2].detached;
 for(const [index,plan] of PLANS.entries()){
  const height=heights[index];
  const {x,panel}=comparisonFrame(index);
  const y=yAt(height), labelX=panel.x+panel.width/2;
  c.textAlign='center';
  altitudeLine(c,x,COMPARISON_BOTTOM,x,COMPARISON_BOTTOM+7,ALTITUDE_INK);
  drawPreview(c,panel,heights[2],launched,plan.color);
  if(index===2&&(triple.phase==='eject'||detached)){
   c.fillStyle='#f2ddaf';
   c.font=font(24);
   const stage=triple.ejectStage===1?'一':'二';
   c.fillText(triple.phase==='eject'?stage+'级正在分离':'已分离 '+detached+' 级',panel.x+panel.width/2,COMPARISON_BOTTOM-28);
  }
  if(launched){
   if(lesson.complete){
    drawResult(c,x,y,height,plan.color,HEIGHT_FILLS[index],font);
   }else{
    drawAltitudeFlight(c,x,y,COMPARISON_BOTTOM,plan.color);
    c.font=font(36,500);
    c.textAlign='right';
    c.fillStyle=plan.color;
    c.fillText(String(Math.round(height)),x-24,y-9);
    c.textAlign='center';
   }
  }
  c.fillStyle=plan.color;
  c.font=font(24,500);
  c.fillText(plan.name,labelX,COMPARISON_BOTTOM+29);
  c.font=font(24);
  c.fillText(conditions[index],labelX,COMPARISON_BOTTOM+54);
  drawSpeedReadout(c,panel,maximumSpeeds[index],plan.color,font);
 }
 c.restore();
}
export function mountStagingComparison({lesson,controls,parts,feedback,invalidate,onRunning,isReady=()=>true}){loadRocketSilhouette(invalidate);
 if(!backdrop.src){
  backdrop.onload=invalidate;
  backdrop.src=new URL('./assets/vertical-launch/ascent.webp',import.meta.url).href;
  launchPad.onload=invalidate;
  launchPad.src=new URL('./assets/launch-pad/force-window-ground.webp',import.meta.url).href;
 }
 const output=document.createElement('output');output.id='dv-metrics';output.className='dv-accessible';output.setAttribute('aria-label','三枚火箭教学数据与相对高度');parts.append(output);const play=document.createElement('button');play.id='dv-play';play.className='rocket-comparison-play';controls.append(play);play.onclick=()=>{lesson.reset();lesson.act();sync();};let last='',wasLaunched;function sync(){
 const launched=lesson.running||lesson.progress>0||lesson.complete;
 if(launched!==wasLaunched){
  if(launched)decorateReplayButton(play);
  else{play.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M5 2.5c0-1 1-1.6 1.9-1.1L22 10.9a1.3 1.3 0 0 1 0 2.2L6.9 22.6c-.9.5-1.9-.1-1.9-1.1z"/></svg>';play.setAttribute('aria-label','发射');play.title='发射';}
  wasLaunched=launched;
 }
 play.disabled=!isReady();onRunning(lesson.running);const text=comparisonFlight(lesson).heights.map((h,i)=>PLANS[i].name+'，'+conditions[i]+'，'+heightText(h,lesson.complete)+'，最大速度 '+maximumSpeeds[i].toFixed(2)+' km/s').join('；');if(text!==last){output.textContent=text;last=text;}feedback.textContent='';invalidate();}sync();return{sync,destroy(){lesson.pause();output.remove();}};}
