// Fixed-endpoint calculation interaction; no free measurement viewport or tool button.
export function mountCalculationDistance(scene, host, { onStart, onDone }) {
  host.innerHTML='<svg viewBox="0 0 1600 900" aria-hidden="true"><path class="calculation-distance-path" pathLength="1"/><text class="calculation-distance-label" text-anchor="middle" hidden=""></text></svg>';
  const path=host.querySelector('path');
  const selected=scene.stage.querySelector('.geo-selected');
  const reference=scene.stage.querySelector('.geo-subsolar');
  const tip=new window.ExperimentUI.OperationTip(scene.stage,{target:selected,icon:'select',spotlight:true,className:'calculation-distance-tip'});
  const shade=document.createElement('div');
  shade.className='distance-focus-shade';shade.setAttribute('aria-hidden','true');
  scene.stage.append(shade);
  let animation=null,focusTimer=null;
  function clearFocus(){clearTimeout(focusTimer);focusTimer=null;scene.stage.classList.remove('is-distance-focus');}

  function phase(value){
    host.dataset.phase=value;
    if(value==='committing'){clearTimeout(focusTimer);scene.stage.classList.add('is-distance-focus');}
    if(value==='idle')clearFocus();
    scene.stage.classList.toggle('is-connecting-distance',value==='committing');
    selected.classList.toggle('distance-target',value==='pickStart');
    reference.classList.toggle('distance-target',value==='pickEnd');
    if(value==='pickStart')tip.show('点击观测点，确定测距起点',selected);
    else if(value==='pickEnd')tip.show('点击太阳直射点确定终点',reference);
    else tip.hide();
  }
  function exit(){host.querySelector('text').setAttribute('hidden','');animation?.cancel();animation=null;path.setAttribute('d','');phase('idle');}
  function enter(){exit();onStart();phase('pickStart');}
  function connect(){
    phase('committing');
    const arc=scene.measureArc(),cam=scene.camera();
    let d='',connected=false;
    for(let i=0;i<=72;i++){
      const p=scene.projectLatLon(arc.selLat+(arc.subLat-arc.selLat)*i/72,arc.selLon);
      if(!p.visible){connected=false;continue;}
      d+=`${connected?'L':'M'}${cam.centre.x+p.normal[0]*cam.radius} ${cam.centre.y-p.normal[1]*cam.radius} `;
      connected=true;
    }
    path.setAttribute('d',d);
    const finish=()=>{
      phase('done');
      const midpoint=path.getPointAtLength(path.getTotalLength()/2);
      const label=host.querySelector('text');
      label.setAttribute('x',midpoint.x);label.setAttribute('y',midpoint.y-16);
      label.textContent=`${Math.round(Math.abs(arc.selLat-arc.subLat)*Math.PI/180*arc.radiusKm)} km`;
      label.removeAttribute('hidden');onDone();
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)clearFocus();
      else focusTimer=setTimeout(clearFocus,800);
    };
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
    animation=path.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:1615,easing:'ease-in-out'});
    animation.onfinish=finish;
  }
  function activate(event){
    if(!scene.calculating||!['pickStart','pickEnd','committing'].includes(host.dataset.phase))return;
    if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
    // Modal dialogs handle their own confirmation; the map only captures background clicks.
    if(event.target.closest('dialog:modal,.calculation-panel,.calculation-center-button,.stage-back,.astro-stage-progress'))return;
    event.preventDefault();event.stopPropagation();
    if(host.dataset.phase==='pickStart'&&selected.contains(event.target))phase('pickEnd');
    else if(host.dataset.phase==='pickEnd'&&reference.contains(event.target))connect();
  }
  scene.stage.addEventListener('click',activate,true);
  scene.stage.addEventListener('keydown',activate,true);
  phase('idle');
  return {enter,exit,destroy(){exit();shade.remove();tip.destroy();scene.stage.removeEventListener('click',activate,true);scene.stage.removeEventListener('keydown',activate,true);}};
}
