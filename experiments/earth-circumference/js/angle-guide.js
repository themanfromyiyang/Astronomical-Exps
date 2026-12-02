/* Geometry is projected from the same 3D sphere as the globe and markers. */
export function mountAngleGuide(scene) {
  const host = document.createElement('div');
  host.className = 'angle-guide';
  host.hidden = true;
  host.innerHTML = `<svg viewBox="0 0 1600 900" aria-hidden="true">
    <circle class="calculation-center-halo" r="16"/><circle class="calculation-center-dot" r="4"/>
    <path class="angle-radius angle-radius-sun"/><path class="angle-radius angle-radius-site"/>
    <path class="angle-arc"/><g class="calculation-rods">
      <g data-rod="site"><path class="calculation-rod"/><path class="calculation-shadow"/><path class="calculation-ray"/><path class="calculation-right"/><path class="calculation-zenith"/><text class="rod-length"/><text class="shadow-length"/><text class="zenith-label"><tspan class="math-variable">θ</tspan><tspan></tspan></text></g>
    </g>
  </svg>
  <output class="angle-value" aria-live="polite"></output>`;
  const centerButton = document.createElement('button');
  centerButton.type = 'button';
  centerButton.className = 'calculation-center-button';
  centerButton.setAttribute('aria-label', '球心：重播圆心连线与圆心角');
  centerButton.hidden = true;
  centerButton.addEventListener('click', () => window.dispatchEvent(new Event('request-angle')));
  scene.stage.append(host, centerButton);
  const centerMarkers = [...host.querySelectorAll('.calculation-center-halo,.calculation-center-dot')];
  const paths = [...host.querySelectorAll('.angle-radius')];
  const arc = host.querySelector('.angle-arc');
  const value = host.querySelector('output');
  let progress = 0, arcProgress = 0;
  let angleFrame = 0;
  let rodGrow = 0;
  let rodGrowId = 0;
  let wasMeasuring = false;

  function reset() {
    cancelAnimationFrame(angleFrame);
    host.dataset.anglePhase = '';
    progress = 0;arcProgress=0;
    host.classList.remove('is-drawing', 'is-revealed');
    value.textContent = '';
    paths.forEach((path) => path.setAttribute('d', ''));
    arc.setAttribute('d', '');
  }
  function paintLocalRods() {
    const arc = scene.measureArc();
    const saved = scene.measurements?.snapshot?.().selected;
    const rodCm = scene.calibration?.rod || 200;
    const shadowCm = saved?.saved ? saved.value : null;
    const cam = scene.camera();
    const rodPx = 168;
    const place = (normal, lift) => ({
      x: cam.centre.x + normal[0] * cam.radius + normal[0] * lift,
      y: cam.centre.y - normal[1] * cam.radius - normal[1] * lift,
    });
    const drawSite = (group, normal, shadow, altitude, incoming) => {
      const base = place(normal, 0);
      const shown = rodPx * Math.min(1, rodGrow / 0.62);
      const tip = { x: base.x, y: base.y - shown };
      const drop = rodGrow > 0.62 && incoming.y > 0.08 ? shown / incoming.y : 0;
      const end = { x: tip.x + incoming.x * drop, y: base.y };
      const away = Math.sign(end.x - base.x) || 1;
      const reach = shadow == null ? 0 : Math.hypot(end.x - base.x, end.y - base.y);
      group.querySelector('.calculation-rod').setAttribute('d', `M${base.x} ${base.y}L${tip.x} ${tip.y}`);
      group.querySelector('.calculation-shadow').setAttribute('d', reach > 2 ? `M${base.x} ${base.y}L${end.x} ${end.y}` : '');
      const rayDx = end.x - tip.x, rayDy = end.y - tip.y;
      const rayLen = Math.hypot(rayDx, rayDy) || 1;
      group.querySelector('.calculation-ray').setAttribute('d', reach > 2 ? `M${tip.x - rayDx / rayLen * 28} ${tip.y - rayDy / rayLen * 28}L${end.x} ${end.y}` : '');
      group.querySelector('.rod-length').textContent = '';
      group.querySelector('.shadow-length').textContent = '';
      const zenith = 90 - altitude;
      const z0 = Math.atan2(base.y - tip.y, base.x - tip.x);
      const z1 = Math.atan2(end.y - tip.y, end.x - tip.x);
      let zSweep = z1 - z0;
      if (zSweep > Math.PI) zSweep -= 2 * Math.PI;
      if (zSweep < -Math.PI) zSweep += 2 * Math.PI;
      const zRadius = 32;
      group.querySelector('.calculation-zenith').setAttribute('d', reach > 2 ? Array.from({ length: 19 }, (_, i) => {
        const t = z0 + zSweep * i / 18;
        return `${i ? 'L' : 'M'}${tip.x + Math.cos(t) * zRadius} ${tip.y + Math.sin(t) * zRadius}`;
      }).join(' ') : '');
      const zenithLabel = group.querySelector('.zenith-label');
      const zMid = z0 + zSweep / 2;
      const labelOffset = Math.cos(zMid) * (zRadius + 22);
      zenithLabel.setAttribute('x', tip.x + (Math.sign(labelOffset) || 1) * Math.max(14, Math.abs(labelOffset)));
      zenithLabel.setAttribute('text-anchor', labelOffset < 0 ? 'end' : 'start');
      zenithLabel.setAttribute('y', tip.y + Math.sin(zMid) * (zRadius + 22));
      zenithLabel.style.visibility = reach > 2 ? '' : 'hidden';
      zenithLabel.lastElementChild.textContent = reach > 2 ? ` ${zenith.toFixed(1)}°` : '';
      const mark = 16;
      group.querySelector('.calculation-right').setAttribute('d', reach > 2
        ? `M${base.x} ${base.y - mark}L${base.x + away * mark} ${base.y - mark}L${base.x + away * mark} ${base.y}`
        : '');
      return { tip, end };
    };
    const site = scene.projectLatLon(arc.selLat, arc.selLon);
    const sub = scene.projectLatLon(arc.subLat, arc.selLon);
    const altitude = shadowCm == null ? null : Math.atan2(rodCm, shadowCm) * 180 / Math.PI;
    const rodsHost = host.querySelector('.calculation-rods');
    // Incoming sunlight is opposite the subsolar surface normal; no reference rod is needed.
    const rdx0 = -sub.normal[0];
    const rdy0 = sub.normal[1];
    const rayLen = Math.hypot(rdx0, rdy0) || 1;
    const rdx = rdx0 / rayLen;
    const rdy = rdy0 / rayLen;
    drawSite(rodsHost.querySelector('[data-rod=site]'), site.normal, shadowCm, altitude ?? 0, { x: rdx, y: rdy });
    rodsHost.dataset.ready = shadowCm == null ? 'partial' : 'measured';
  }
  function paint() {
    host.hidden = !scene.measuring;
    centerButton.hidden = !scene.calculating;
    centerButton.disabled = !scene.stage.classList.contains('rods-ready');
    if (!scene.measuring) {
      if (wasMeasuring) reset();
      wasMeasuring = false;
      return;
    }
    wasMeasuring = true;
    const geometry = scene.centralAngle();
    const c = geometry.center;
    centerButton.style.left = `${c.x}px`;
    centerButton.style.top = `${c.y}px`;
    for (const marker of centerMarkers) {
      marker.style.display = scene.calculating ? '' : 'none';
      marker.setAttribute('cx', c.x);
      marker.setAttribute('cy', c.y);
    }
    const rods=host.querySelector('.calculation-rods');
    const rodsReady=scene.calculating&&scene.stage.classList.contains('rods-ready');
    rods.style.display=rodsReady?'':'none';
    if(rodsReady) paintLocalRods();
    [geometry.from, geometry.to].forEach((p, i) => {
      const x = p.x + (c.x - p.x) * progress;
      const y = p.y + (c.y - p.y) * progress;
      paths[i].setAttribute('d', `M${p.x} ${p.y}L${x} ${y}`);
    });
    arc.setAttribute('d', arcProgress>0 ? geometry.arc.slice(0,Math.max(2,Math.ceil(geometry.arc.length*arcProgress))).map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ') : '');
    value.style.left = `${geometry.label.x}px`;
    value.style.top = `${geometry.label.y}px`;
    const saved = scene.measurements?.snapshot?.().selected;
    const theta = saved?.saved ? Math.atan(saved.value / (scene.calibration?.rod || 1)) * 180 / Math.PI : null;
    value.textContent = arcProgress === 1 && theta != null ? `球心角 ${theta.toFixed(1)}°` : '';
  }
  window.addEventListener('show-angle', () => {
    if (!scene.calculating) return;
    reset();
    host.classList.add('is-drawing');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    function frame(now) {
      const elapsed = reduced ? 1800 : now - start;
      progress = Math.min(1, elapsed / 900);
      arcProgress=Math.max(0,Math.min(1,(elapsed-900)/600));
      const phase = elapsed < 900 ? 'lines' : elapsed < 1800 ? 'center' : 'done';
      if (host.dataset.anglePhase !== phase) {
        host.dataset.anglePhase = phase;
        window.dispatchEvent(new CustomEvent('angle-progress', { detail: { phase } }));
      }
      host.classList.toggle('is-revealed', elapsed >= 900);
      paint();
      if (phase !== 'done') angleFrame = requestAnimationFrame(frame);
    }
    frame(start);
  });
  window.addEventListener('cancel-angle', reset);
  window.addEventListener('pagehide', () => { cancelAnimationFrame(angleFrame); cancelAnimationFrame(rodGrowId); });
  window.addEventListener('rods-ready',()=>{
    cancelAnimationFrame(rodGrowId);
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){rodGrow=1;paint();return;}
    const t0=performance.now();
    const step=(now)=>{
      const t=Math.min(1,(now-t0)/1100);
      rodGrow=t*t*(3-2*t);
      paint();
      if(t<1)rodGrowId=requestAnimationFrame(step);
    };
    rodGrow=0;
    rodGrowId=requestAnimationFrame(step);
  });
  window.addEventListener('globe-mode-change',()=>{if(!scene.calculating){cancelAnimationFrame(rodGrowId);rodGrow=0;}});
  window.addEventListener('globe-frame', paint);
  window.addEventListener('globe-mode-change', ()=>{reset();paint();});
}
