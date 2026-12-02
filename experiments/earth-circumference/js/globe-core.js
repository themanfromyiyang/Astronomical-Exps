import { createNoonFeedback } from './noon-feedback.js';
import { SOLAR_MODEL_VERSION, daysInYear, calendarDay, declination, dateFromDay } from './solar-calendar.js';
/* EXP-04 地球：共用交互层。
 *
 * 白底线框版（index.html）与纹理版（textured.html）共用这一份状态机与手势/键盘逻辑，
 * 只有渲染器不同。这样「两版交互一致」是结构上保证的，不靠人工对齐两处代码。
 *
 * 渲染器接口（renderer）：
 *   init(canvas) -> boolean      初始化 WebGL，返回是否成功
 *   resize(sizePx)               画布像素尺寸变化
 *   draw(scene)                  绘制一帧；scene 提供 basis / 状态 / 舞台参数
 */

export const STAGE_W = 1600;
export const STAGE_H = 900;

export const GLOBE_CENTER = { x: 400, y: 400 };  // 逻辑坐标（CSS y 向下）
export const GLOBE_RADIUS = 202;                  // 逻辑像素

/* The axial direction is fixed for the one-year teaching model. Dates move
 * Earth along its orbit and change the sunlight direction; they never tilt
 * or turn the axis. */
export const AXIAL_TILT_DEG = 23.44;
export const FIXED_AXIS_SCREEN_TILT = -AXIAL_TILT_DEG;
export const TILT_MIN = AXIAL_TILT_DEG;
export const TILT_MAX = AXIAL_TILT_DEG;
export const TILT_INIT = FIXED_AXIS_SCREEN_TILT;

export function subsolarLatFromPhase(phase, year=new Date().getFullYear()) {
  const n=1+Math.round(Math.min(1,Math.max(0,phase))*(daysInYear(year)-1));
  return declination(year,n);
}

/** 初始自转角：让 (0°,0°) 的直射点落在可见的光照侧，与参考图一致 */
export const SPIN_INIT = -33;

/** 画布相对球体的放大系数：必须 >1，否则大气辉光会被画布边缘切出一条直线 */
export const GLOW_PAD = 1.42;

/** 固定太阳方向：光线自右上射向左下，与水平约 27°，略朝观察者给出体积感。
 *  screen 坐标：x 右、y 上、z 朝观察者。 */
export const SUN = (() => {
  const a = (27 * Math.PI) / 180;
  const v = [Math.cos(a), Math.sin(a), 0.34];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n);
})();

/** Local-noon close-up, viewed from the sunward side of the selected meridian.
 * This camera follows the orbit; it is not the fixed camera of the orbit diagram.
 * The fixed equatorial viewing azimuth avoids the old tangent sign flip at equinox.
 * The same unit vector drives lighting, rays and the subsolar surface normal.
 */
export function sunForOrbitDate(year, day) {
  const {axis, e2} = basisVectors(FIXED_AXIS_SCREEN_TILT, 0);
  const delta = declination(year, day) * Math.PI / 180;
  // Keep the noon meridian just inside the right limb so it stays selectable.
  const azimuth = 7 * Math.PI / 180;
  return axis.map((v, i) => v * Math.sin(delta)
    + (e2[i] * Math.cos(azimuth) + (i === 2 ? Math.sin(azimuth) : 0)) * Math.cos(delta));
}

/** Backwards-compatible phase helper shared by older exports and tests. */
export function sunForPhase(phase, axis, year = new Date().getFullYear()) {
  const day = 1 + Math.round(Math.min(1, Math.max(0, phase)) * (daysInYear(year) - 1));
  return sunForOrbitDate(year, day);
}

/** 由朝向角和自转角求一组正交基（屏幕坐标，y 向上）。
 *  axis 为地轴（北），e2/e3 是赤道平面内的两个轴，已按自转角旋转。 */
export function basisVectors(tiltDeg, spinDeg) {
  const t = (tiltDeg * Math.PI) / 180;
  const s = (spinDeg * Math.PI) / 180;

  const axis = [-Math.sin(t), Math.cos(t), 0];   // 北极偏左上，与参考图一致
  const e2 = [Math.cos(t), Math.sin(t), 0];
  const e3 = [
    axis[1] * e2[2] - axis[2] * e2[1],
    axis[2] * e2[0] - axis[0] * e2[2],
    axis[0] * e2[1] - axis[1] * e2[0],
  ];

  const cs = Math.cos(s);
  const sn = Math.sin(s);
  const r2 = e2.map((v, i) => cs * v + sn * e3[i]);
  // 注意：r3 = -sin(s)*e2 + cos(s)*e3；这里映射的是 e3，e2 分量必须按下标取
  const r3 = e3.map((v, i) => -sn * e2[i] + cs * v);
  return { axis, e2: r2, e3: r3 };
}

/** 经纬度 → 屏幕逻辑坐标（CSS y 向下）。
 *  返回 { x, y, visible }，visible=false 表示在球背面。 */
export function projectLatLon(latDeg, lonDeg, basis) {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const q = [
    Math.cos(lat) * Math.cos(lon),   // 沿 e2
    Math.sin(lat),                   // 沿地轴
    Math.cos(lat) * Math.sin(lon),   // 沿 e3
  ];
  const x = q[0] * basis.e2[0] + q[1] * basis.axis[0] + q[2] * basis.e3[0];
  const y = q[0] * basis.e2[1] + q[1] * basis.axis[1] + q[2] * basis.e3[1];
  const z = q[0] * basis.e2[2] + q[1] * basis.axis[2] + q[2] * basis.e3[2];
  return {
    x: GLOBE_CENTER.x + x * GLOBE_RADIUS,
    y: GLOBE_CENTER.y - y * GLOBE_RADIUS,   // 屏幕 y 向下
    visible: z > 0.02,
    normal: [x, y, z],
  };
}

/** 地球到太阳的方向 → 地球局部经纬度（直射点）。
 *  直射点不是固定在地表的地理点：它是"太阳正上方那一点"，随日期和
 *  当地正午自转对齐而改变经度/纬度。 */
export function subsolarLatLon(basis, sun) {
  const local = [
    sun[0] * basis.e2[0] + sun[1] * basis.e2[1] + sun[2] * basis.e2[2],
    sun[0] * basis.axis[0] + sun[1] * basis.axis[1] + sun[2] * basis.axis[2],
    sun[0] * basis.e3[0] + sun[1] * basis.e3[1] + sun[2] * basis.e3[2],
  ];
  const len = Math.hypot(local[0], local[1], local[2]) || 1;
  const lat = (Math.asin(local[1] / len) * 180) / Math.PI;
  const lon = (Math.atan2(local[2], local[0]) * 180) / Math.PI;
  return { lat, lon };
}

const fmtLat = (v) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? 'N' : 'S'}`;
const fmtLon = (v) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? 'E' : 'W'}`;

/** 屏幕点 → 球面经纬度。供"拖动选择位置"使用；只在前半球有效，超出轮廓贴到边缘。 */
export function screenToLatLon(px, py, basis) {
  // px/py 为相对球心、以球半径为 1 的归一化坐标（y 向上）
  const len = Math.hypot(px, py);
  let nx = px;
  let ny = py;
  if (len > 0.999) { nx = (px / len) * 0.999; ny = (py / len) * 0.999; }
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  // Screen (nx, ny, nz) is already in the same frame as the basis vectors.
  // Recover local (e2, axis, e3) by projection; multiplying the basis forward
  // maps local coordinates out to the screen and misses the clicked point.
  const dot = (v) => nx * v[0] + ny * v[1] + nz * v[2];
  const local = [dot(basis.e2), dot(basis.axis), dot(basis.e3)];
  const l = Math.hypot(local[0], local[1], local[2]) || 1;
  return {
    lat: (Math.asin(local[1] / l) * 180) / Math.PI,
    lon: (Math.atan2(local[2], local[0]) * 180) / Math.PI,
  };
}

export function createScene(sceneRenderer) {
  const today=new Date(),year=today.getFullYear(),day=calendarDay(year,today.getMonth()+1,today.getDate());
  const initialDay=day;
  const state = {
  year,day,
  spin: SPIN_INIT,
  phase: (day-1)/(daysInYear(year)-1), // Calendar position, inclusive endpoints.
  sun: SUN.slice(),              // 当前太阳方向（随公转日期变化，地轴不变）
  tilt: TILT_INIT,
  zoom: 1,                       // 相机缩放（测量视角用）
  focus: { x: GLOBE_CENTER.x, y: GLOBE_CENTER.y },   // 相机对准的逻辑坐标
  measuring: false,
};

  /* ---------- 投影：逻辑坐标 <-> 舞台坐标（唯一真源） ----------
     画布恒以 GLOBE_CENTER 为中心（CSS left/top + translate(-50%,-50%)），
     shader 在画布内按 (p − focus)·zoom 绘制。因此：
       stage = (p − focus)·zoom + GLOBE_CENTER
     之前标记层用的是「+ 舞台中心 (800,450)」，与画布中心 (781,324) 差 (19,126)，
     导致标记、测量弧、直射点全部偏移 126px；反向换算又没这个偏移，往返不自洽。 */
  const rotateView = (n) => {
    const c=Math.cos(state.roll||0),s=Math.sin(state.roll||0);
    return [c*n[0]-s*n[1],s*n[0]+c*n[1],n[2]];
  };
  const rotatePoint = p => {
    const n=rotateView([p.x-GLOBE_CENTER.x,GLOBE_CENTER.y-p.y,0]);
    return {...p,x:GLOBE_CENTER.x+n[0],y:GLOBE_CENTER.y-n[1]};
  };
  const toStage = p => {const q=rotatePoint(p);return {
    x:(q.x-state.focus.x)*state.zoom+GLOBE_CENTER.x,
    y:(q.y-state.focus.y)*state.zoom+GLOBE_CENTER.y,visible:p.visible};};
  const fromStage = (sx,sy) => {
    const x=(sx-GLOBE_CENTER.x)/state.zoom+state.focus.x-GLOBE_CENTER.x;
    const y=GLOBE_CENTER.y-((sy-GLOBE_CENTER.y)/state.zoom+state.focus.y);
    const c=Math.cos(state.roll||0),s=Math.sin(state.roll||0);
    return {x:GLOBE_CENTER.x+c*x+s*y,y:GLOBE_CENTER.y-(-s*x+c*y)};
  };
  const viewBasis = b => ({axis:rotateView(b.axis),e2:rotateView(b.e2),e3:rotateView(b.e3)});

  let dirty = true;
  let pixelScale = 1;
  let debugMode = 0;

  const stage = document.getElementById('stage');
  const overviewZoom = Number(stage.dataset.overviewZoom) || 1;
  const overviewFocus = { x: GLOBE_CENTER.x,
    y: GLOBE_CENTER.y - (Number(stage.dataset.overviewOffsetY) || 0) / overviewZoom };
  state.zoom = overviewZoom;
  state.focus = { ...overviewFocus };
  const canvas = document.getElementById('globe');
  const axisLine = document.getElementById('axisLine');
  const axisGrip = document.getElementById('axisGrip');
  const timeline = document.getElementById('timeline');
  const ticks = document.getElementById('ticks');
  const caret = document.getElementById('caret');
  const spinValue = document.getElementById('spinValue');
  const tiltValue = document.getElementById('tiltValue');
  const seasons = [...document.querySelectorAll('.season')];
  const timeCard = document.createElement('div');
  timeCard.className = 'local-time-card';
  timeCard.hidden = true;
  timeCard.innerHTML = `<button type="button" class="calendar-card" data-axis-button="date" aria-label="日期，切换一年时间轴" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M8 2h2v3h4V2h2v3h2a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h2Zm-2 9h12v2H6Z"/></svg><span>日期</span><output id="footerDate"></output></button><button type="button" class="calendar-card" data-axis-button="time" aria-label="当地时间，切换24小时时间轴" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1 4h2v5l4 2-1 2-5-3Z"/></svg><span>当地时间</span><output id="localSolarTime">—</output><span class="local-time-hint">未选点</span></button>`;
  stage.append(timeCard);
  const localSolarOut = timeCard.querySelector('#localSolarTime');
  const localHint = timeCard.querySelector('.local-time-hint');
  const noonFeedback = createNoonFeedback(stage);
  let selectedAxis = 'date';
  const dateOut = timeCard.querySelector('#footerDate');
  const axisButtons = [...timeCard.querySelectorAll('[data-axis-button]')];
  const timelineStepper = document.getElementById('timelineStepper');
  const timelineStepButtons = [...document.querySelectorAll('[data-timeline-step]')];
  axisButtons.forEach(button=>button.addEventListener('click',()=>{
    if (button.disabled) return;
    window.dispatchEvent(new CustomEvent('manual-time-control'));
    selectedAxis=button.dataset.axisButton;
    updateUI();dirty=true;
  }));
  const referenceLongitude = () => stage.classList.contains('has-selection') ? selectedLongitude() : 0;
  const timeAxis = () => selectedAxis === 'time' && !state.measuring;
  const solarMinutes = () => {
    const solar = localSolarTime(state.spin, referenceLongitude());
    const [hours,minutes] = solar.text.split(':').map(Number);
    return hours*60+minutes;
  };
  function adjustTime(minutes) {
    const wasNoon = localSolarTime(state.spin, referenceLongitude()).noon;
    setSpin(noonSpinValue(referenceLongitude()) + (Math.max(0,Math.min(1439,minutes))-720)/4);
    updateUI();
    if (stage.classList.contains('has-selection') && !wasNoon && localSolarTime().noon) noonFeedback.play();
  }
  function stepTimeline(direction,coarse){
    if (state.measuring) return;
    window.dispatchEvent(new CustomEvent('manual-time-control'));
    if (timeAxis()) {
      noonFeedback.unlock();
      adjustTime(solarMinutes()+direction*(coarse?60:5));
    } else {
      setPhase(state.phase+direction*(coarse?7:1)/(daysInYear(state.year)-1));
      updateUI();
    }
  }
  timelineStepButtons.forEach(button=>button.addEventListener('click',()=>stepTimeline(-1,button.dataset.timelineStep==='coarse')));
  stage.addEventListener('timeline-forward-step',event=>stepTimeline(1,event.detail.coarse));
  const markers = [...document.querySelectorAll('[data-latlon], [data-subsolar]')];

  /* ---------- 舞台缩放 ---------- */
  function layout() {
    const viewScale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    document.documentElement.style.setProperty('--stage-scale', String(viewScale));

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    // 测量视角下画布要足够大以容纳放大后的球体与平移，且不跟随 dpr（软件光栅器下过慢）
    const cssSize = 1600;
    pixelScale = viewScale * dpr;
    const size = Math.max(64, Math.round(cssSize * pixelScale));
    canvas.width = size;
    canvas.height = size;
    // 两种入口的历史定位方式不同；统一把画布中心锚到球体逻辑中心。
    canvas.style.left = `${GLOBE_CENTER.x}px`;
    canvas.style.top = `${GLOBE_CENTER.y}px`;
    canvas.style.transform = 'translate(-50%, -50%)';
    canvas.style.width = `${cssSize}px`;
    canvas.style.height = `${cssSize}px`;
    sceneRenderer.resize(size, size);
    dirty = true;
  }

  /* ---------- UI ---------- */
  function updateUI() {
    const basis = basisVectors(state.tilt, state.spin);

    const dir = { x: basis.axis[0], y: -basis.axis[1] };   // 北极方向（CSS y 向下）
    const out = GLOBE_RADIUS * 1.14;
    const inn = GLOBE_RADIUS * 1.14;
    const south = toStage({x:GLOBE_CENTER.x-dir.x*inn,y:GLOBE_CENTER.y-dir.y*inn});
    const north = toStage({x:GLOBE_CENTER.x+dir.x*out,y:GLOBE_CENTER.y+dir.y*out});
    axisLine.setAttribute('x1', String(south.x));
    axisLine.setAttribute('y1', String(south.y));
    axisLine.setAttribute('x2', String(north.x));
    axisLine.setAttribute('y2', String(north.y));

    const outer = document.getElementById('axisOuter');
    if (outer) {
      const a = toStage({x:GLOBE_CENTER.x-dir.x*GLOBE_RADIUS,y:GLOBE_CENTER.y-dir.y*GLOBE_RADIUS});
      const b = toStage({x:GLOBE_CENTER.x+dir.x*GLOBE_RADIUS,y:GLOBE_CENTER.y+dir.y*GLOBE_RADIUS});
      outer.setAttribute('d', `M${south.x} ${south.y}L${a.x} ${a.y}M${b.x} ${b.y}L${north.x} ${north.y}`);
    }

    axisGrip.style.left = GLOBE_CENTER.x + dir.x * out + 'px';
    axisGrip.style.top = GLOBE_CENTER.y + dir.y * out + 'px';
    axisGrip.setAttribute('aria-valuenow', state.tilt.toFixed(1));

    const solarNow = stage.classList.contains('has-selection') ? localSolarTime() : null;
    stage.classList.toggle('awaiting-noon', Boolean(solarNow) && !solarNow.noon && !state.measuring && !state.calculating);
    stage.classList.toggle('at-local-noon', Boolean(solarNow?.noon) && !state.measuring);

    // 标记：直射点由当前日期的太阳方向换算；其余是固定地理点，转到背面自动隐藏
    for (const el of markers) {
      if (el.dataset.subsolar !== undefined) {
        const { lat, lon } = subsolarLatLon(basis, state.sun);
        const p = projectLatLon(lat, lon, basis);
        const st = toStage(p);
        el.style.left = st.x + 'px';
        el.style.top = st.y + 'px';
        el.hidden = !state.measuring && !solarNow?.noon; // Reveal the marker only after the selected site reaches noon.
        const latEl = el.querySelector('[data-lat]');
        const lonEl = el.querySelector('[data-lon]');
        if (latEl) latEl.textContent = fmtLat(lat);
        if (lonEl) lonEl.textContent = fmtLon(lon);
        continue;
      }
      const lat = Number(el.dataset.latlon.split(',')[0]);
      const lon = Number(el.dataset.latlon.split(',')[1]);
      const p = projectLatLon(lat, lon, basis);
      const st = toStage(p);
      el.style.left = st.x + 'px';
      el.style.top = st.y + 'px';
      el.hidden = !p.visible;
    }

    const frac = state.phase;
    // 四季分段：以节气为中心取最近的一季
    const modelPhase=((state.day+284)/daysInYear(state.year))%1;
    const idx=Math.floor(((modelPhase+.125)%1)*4);
    seasons.forEach((el,i)=>{el.setAttribute('data-active',String(i===idx));const anchor=(1+i*.25)*daysInYear(state.year)-284;el.style.left=((anchor-1)/(daysInYear(state.year)-1)*100)+'%';});
    const selectedDate=document.getElementById('selectedDate');
    if(selectedDate){const parts=dateFromDay(state.year,state.day).split('-');selectedDate.textContent=Number(parts[1])+'\u6708'+Number(parts[2])+'\u65e5';}
    timeline.setAttribute('aria-valuetext',dateFromDay(state.year,state.day));
    timeline.dataset.model=SOLAR_MODEL_VERSION;

    const px = Math.min(1, Math.max(0, frac)) * 100;
    caret.style.left = px + '%';
    timeline.style.setProperty('--date-progress', px + '%');
    timeline.setAttribute('aria-valuenow', String(Math.round(px)));

    spinValue.textContent = Math.round(((state.spin % 360) + 360) % 360) + '°';
    const showTime = !state.measuring;
    timeCard.hidden = !showTime;
    const displaySolar = solarNow || localSolarTime(state.spin, 0);
    localSolarOut.textContent = displaySolar.text;
    localHint.textContent = '';
    const timeButton=axisButtons.find(button=>button.dataset.axisButton==='time');
    timeButton.querySelector('span:not(.local-time-hint)').textContent=solarNow?'当地时间':'0°经线时间';
    timeButton.setAttribute('aria-label',solarNow?'观测点当地太阳时，切换24小时时间轴':'0°经线时间（当地太阳时），切换24小时时间轴');
    const dateParts=dateFromDay(state.year,state.day).split('-');
    dateOut.textContent=`${Number(dateParts[1])}月${Number(dateParts[2])}日`;
    timeCard.classList.toggle('is-noon', Boolean(solarNow?.noon));
    const isTime = timeAxis();
    axisButtons.forEach(button=>{
      const isTimeButton=button.dataset.axisButton==='time';
      button.disabled=false;
      button.setAttribute('aria-pressed',String(isTimeButton===isTime));
    });
    timeline.dataset.axis = isTime ? 'time' : 'date';
    timelineStepper.dataset.axis = isTime ? 'time' : 'date';
    timelineStepper.setAttribute('aria-label', isTime ? '当地时间后退调节' : '日期后退调节');
    timelineStepButtons.forEach(button=>{
      const coarse=button.dataset.timelineStep==='coarse';
      button.setAttribute('aria-label',isTime?(coarse?'当地时间后退1小时':'当地时间后退5分钟'):(coarse?'日期后退一周':'日期后退一天'));
      button.disabled=isTime?solarMinutes()<=0:state.day<=1;
    });
    timeline.setAttribute('aria-label', isTime ? (solarNow?'观测点当地时间':'0°经线时间（当地太阳时）') : '观测日期');
    timeline.setAttribute('aria-valuemax', isTime ? '1439' : '100');
    timeline.querySelector('.timeline-end-left').textContent = isTime ? '00:00' : '1月1日';
    timeline.querySelector('.timeline-end-right').textContent = isTime ? '23:59' : '12月31日';
    if (isTime) {
      const minutes = solarMinutes();
      caret.style.left = `${minutes/1439*100}%`;
      timeline.setAttribute('aria-valuenow', String(minutes));
      timeline.setAttribute('aria-valuetext', displaySolar.text);
      if (selectedDate) selectedDate.textContent = '12:00';
    }
    const delta = subsolarNow(basis).lat;      // 实际呈现的直射纬度
    tiltValue.textContent = `${delta >= 0 ? 'N' : 'S'}${Math.abs(delta).toFixed(1)}°`;
    return basis;
  }

  /** 当前姿态下太阳直射点的经纬度 */
  function subsolarNow(basis, sun = state.sun) {
    const local = [
      sun[0] * basis.e2[0] + sun[1] * basis.e2[1] + sun[2] * basis.e2[2],
      sun[0] * basis.axis[0] + sun[1] * basis.axis[1] + sun[2] * basis.axis[2],
      sun[0] * basis.e3[0] + sun[1] * basis.e3[1] + sun[2] * basis.e3[2],
    ];
    const l = Math.hypot(local[0], local[1], local[2]) || 1;
    return {
      lat: (Math.asin(local[1] / l) * 180) / Math.PI,
      lon: (Math.atan2(local[2], local[0]) * 180) / Math.PI,
    };
  }

  const NOON_TOLERANCE_DEG = 0.51;

  function selectedLongitude() {
    if (!picker?.dataset.latlon) return null;
    const lon = Number(picker.dataset.latlon.split(',')[1]);
    return Number.isFinite(lon) ? lon : null;
  }

  function wrapLongitude(delta) {
    return ((delta + 540) % 360) - 180;
  }

  /** The orbital component of Earth's rotation changes the solar-time
   * remainder by about 3.9 minutes per calendar day. Full 360-degree daily
   * turns cancel in the displayed local-solar-time cycle, so only this
   * teacher-scale annual advance needs to be kept here. */
  function spinForCalendarDay(calendarDayNumber) {
    const elapsedDays=calendarDayNumber-initialDay;
    return SPIN_INIT+elapsedDays*360/daysInYear(state.year);
  }

  /** 让所选点与太阳直射点落在同一条经线上：把直射点经度对齐到所选点经度。
   *  自转角增加 s 会使局部经度整体减少 s，故 s = lon_sub(0) − lon_selected。 */
  function noonSpinValue(lonP = selectedLongitude()) {
    if (lonP == null) return state.spin;
    const lonSub0 = subsolarNow(basisVectors(state.tilt, 0)).lon;
    return wrapLongitude(lonSub0 - lonP);
  }

  function alignToSelected() {
    if (selectedLongitude() == null) return;
    state.spin = noonSpinValue();
    dirty = true;
  }

  /** Local solar time at the selected longitude. East of the subsolar meridian is afternoon. */
  function localSolarTime(spin = state.spin, lonP = selectedLongitude()) {
    if (lonP == null) return null;
    const delta = wrapLongitude(lonP - subsolarNow(basisVectors(state.tilt, spin)).lon);
    const noon = Math.abs(delta) <= NOON_TOLERANCE_DEG;
    if (noon) return { delta, text: '12:00', noon: true };
    const minutes = Math.round((delta / 15) * 60);
    const total = ((12 * 60 + minutes) % (24 * 60) + 24 * 60) % (24 * 60);
    const hh = Math.floor(total / 60);
    const mm = total % 60;
    return { delta, text: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, noon: false };
  }

  /** 设置年相位：只改变公转位置和太阳方向；地轴方向和倾角保持不变。
   *  未选点时，0°经线时间随公转日期一起推进；点选之后的自转留给用户
   *  通过底部时间轴调整，日期变化不再把地球拉回正午。 */
  function setPhase(phase, { allowMeasuring = false, keepNoon = false, preserveCamera = false } = {}) {
    if (state.measuring && !allowMeasuring) return false;
    phase=(initialDay-1)/(daysInYear(state.year)-1);
    if (!preserveCamera) camAnim = null;
    stage.classList.remove('aligning-point');
    const d=daysInYear(state.year);
    state.day=1+Math.round(Math.min(1,Math.max(0,phase))*(d-1));
    state.phase=(state.day-1)/(d-1);
    state.sun=sunForOrbitDate(state.year,state.day);
    state.tilt=FIXED_AXIS_SCREEN_TILT;

    const hasSelection = stage.classList.contains('has-selection');
    state.phaseAligned = !hasSelection;
    if (!hasSelection) state.spin=spinForCalendarDay(state.day);
    if (keepNoon && hasSelection) state.spin=noonSpinValue();
    dirty = true;
    return true;
  }

  function setSpin(value) {
    if (state.measuring) return;
    state.spin = value;
    if (stage.classList.contains('has-selection') && !camAnim) {
      const delta = wrapLongitude(noonSpinValue() - value);
      if (Math.abs(delta) <= NOON_TOLERANCE_DEG) state.spin = noonSpinValue();
    }
    dirty = true;
  }

  /* ---------- 自转：球面拖动 ---------- */
  canvas.tabIndex = 0;
  axisGrip.tabIndex = -1;
  axisGrip.setAttribute('aria-hidden', 'true');
  let clickStart = null;
  canvas.addEventListener('pointerdown', (ev) => {
    if (state.measuring) return;
    clickStart = { x: ev.clientX, y: ev.clientY };
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointerup', (ev) => {
    const start = clickStart; clickStart = null;
    if (state.measuring || !start || Math.hypot(ev.clientX-start.x, ev.clientY-start.y)>6) return;
    const rect = stage.getBoundingClientRect();
    const scale = rect.width / STAGE_W;
    const point = fromStage((ev.clientX-rect.left)/scale, (ev.clientY-rect.top)/scale);
    const nx = (point.x-GLOBE_CENTER.x)/GLOBE_RADIUS;
    const ny = (GLOBE_CENTER.y-point.y)/GLOBE_RADIUS;
    if (nx*nx+ny*ny>1 || !picker) return;
    const {lat,lon:clickedLongitude} = screenToLatLon(nx,ny,basisVectors(state.tilt,state.spin));
    if(state.meridianAligning)return;
    if(state.pickingMeridian){
      state.selectedMeridian=Math.round(clickedLongitude);
      picker.dataset.latlon=`0,${state.selectedMeridian}`;
      paintPicker();updateUI();dirty=true;
      window.dispatchEvent(new CustomEvent('meridian-selection-change',{detail:{fromGlobe:true}}));
      return;
    }
    const lon = state.selectedMeridian ?? 0;
    picker.dataset.latlon = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    if (!stage.classList.contains('has-selection')) selectedAxis='time';
    stage.classList.add('has-selection');
    stage.classList.remove('aligning-point');
    picker.querySelector('.geo-ring')?.animate([{scale:'1'},{scale:'1.5'},{scale:'1'}],{duration:400});
    state.spin=noonSpinValue(lon);
    paintPicker(); updateUI();
    dirty = true; // Refresh guides and entry gates after a point-only change.
  });
  canvas.addEventListener('pointercancel',()=>{clickStart=null;});

  let dragTimeline = false;
  function tiltFromClientX(clientX) {
    const rect = timeline.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    if (timeAxis()) adjustTime(Math.round(frac*1439));
    else setPhase(frac);
    updateUI();
  }
  timeline.addEventListener('pointerdown', (ev) => {
    if (state.measuring) return;      // 测量镜头内不响应
    window.dispatchEvent(new CustomEvent('manual-time-control'));
    if (timeAxis()) noonFeedback.unlock();
    dragTimeline = true;
    timeline.setPointerCapture(ev.pointerId);
    tiltFromClientX(ev.clientX);
  });
  timeline.addEventListener('pointermove', (ev) => { if (dragTimeline && !state.measuring) tiltFromClientX(ev.clientX); });
  const endTimeline = () => { dragTimeline = false; };
  timeline.addEventListener('pointerup', endTimeline);
  timeline.addEventListener('pointercancel', endTimeline);
  timeline.addEventListener('keydown', (ev) => {
    if (state.measuring) return;      // 测量镜头内不响应
    if (['ArrowRight','ArrowUp','ArrowLeft','ArrowDown','Home','End'].includes(ev.key)) {
      window.dispatchEvent(new CustomEvent('manual-time-control'));
    }
    if (timeAxis()) {
      const direction = ['ArrowRight','ArrowUp'].includes(ev.key) ? 1 : ['ArrowLeft','ArrowDown'].includes(ev.key) ? -1 : 0;
      if (direction || ev.key === 'Home' || ev.key === 'End') {
        ev.preventDefault();noonFeedback.unlock();
        adjustTime(ev.key === 'Home' ? 0 : ev.key === 'End' ? 1439 : solarMinutes()+direction*(ev.shiftKey?15:5));
      }
      return;
    }
    const step = ev.shiftKey ? 5 : 1;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') { setPhase(state.phase + step / (daysInYear(state.year)-1)); updateUI(); ev.preventDefault(); }
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') { setPhase(state.phase - step / (daysInYear(state.year)-1)); updateUI(); ev.preventDefault(); }
  });

  /* ---------- 选择位置：拖动白色圆环（两版共用） ---------- */
  const picker = document.querySelector('[data-selectable]');
  const latOut = document.getElementById('selectedLat');
  const lonOut = document.getElementById('selectedLon');
  let picking = false;

  function paintPicker() {
    if (!picker || !latOut || !lonOut) return;
    const [lat, lon] = picker.dataset.latlon.split(',').map(Number);
    latOut.textContent = fmtLat(lat);
    lonOut.textContent = fmtLon(lon);
    const label = picker.querySelector('.geo-label i');
    if (label) label.textContent = `${fmtLat(lat)}, ${fmtLon(lon)}`;
  }

  if (picker) {
    picker.style.pointerEvents = 'none';
    paintPicker();
  }

  const R_EARTH_KM = 6371;
  function measureArc() {
    if (!picker) return null;
    const basis = basisVectors(state.tilt, state.spin);
    const sub = subsolarNow(basis);
    const [latP, lonP] = picker.dataset.latlon.split(',').map(Number);
    const map = toStage;
    const pts = [];
    const N = 28;
    for (let i = 0; i <= N; i += 1) {
      pts.push(map(projectLatLon(sub.lat + ((latP - sub.lat) * i) / N, lonP, basis)));
    }
    const deltaDeg = Math.abs(latP - sub.lat);
    return {
      pts,
      deltaDeg,
      km: (deltaDeg * Math.PI / 180) * R_EARTH_KM,
      radiusKm: R_EARTH_KM,
      subLat: sub.lat,
      selLat: latP,
      selLon: lonP,
      sub: map(projectLatLon(sub.lat, lonP, basis)),
      sel: map(projectLatLon(latP, lonP, basis)),
    };
  }

  function centreOnTwoPoints() {   // 供旧调用方保留
    const basis = basisVectors(state.tilt, state.spin);
    const sub = subsolarNow(basis);
    const [latP, lonP] = picker.dataset.latlon.split(',').map(Number);
    const a = projectLatLon(sub.lat, lonP, basis);
    const b = projectLatLon(latP, lonP, basis);
    // 把两点中点对到舞台中心偏上一点，确保两点都完整在画面内
    state.focus = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  /* 运镜过渡：缩放与焦点用缓动插值，避免硬切 */
  let camAnim = null;
  function animateCamera(to, ms = 1600, onDone) {
    const from = { zoom: state.zoom, fx: state.focus.x, fy: state.focus.y, spin: state.spin, observation: state.observation || 0, roll:state.roll||0, gridOnly:state.gridOnly||0 };
    camAnim = { from, to, t0: performance.now(), ms:matchMedia('(prefers-reduced-motion: reduce)').matches?1:ms, onDone };
  }
  function stepCamera(now) {
    if (!camAnim) return false;
    const k = Math.min(1, (now - camAnim.t0) / camAnim.ms);
    const e = k * k * k * (k * (k * 6 - 15) + 10);   // smootherstep: zero velocity and acceleration at both ends
    state.observation = camAnim.from.observation + ((camAnim.to.observation ?? camAnim.from.observation) - camAnim.from.observation) * e;
    for(const key of ['roll','gridOnly']) state[key]=camAnim.from[key]+((camAnim.to[key]??camAnim.from[key])-camAnim.from[key])*e;
    state.zoom = camAnim.from.zoom + (camAnim.to.zoom - camAnim.from.zoom) * e;
    if (camAnim.to.spin !== undefined) {
      // 朝向也一起平滑过渡（走最短角度）
      let d = camAnim.to.spin - camAnim.from.spin;
      d = ((d + 540) % 360) - 180;
      state.spin = camAnim.from.spin + d * e;
    }
    state.focus = {
      x: camAnim.from.fx + (camAnim.to.fx - camAnim.from.fx) * e,
      y: camAnim.from.fy + (camAnim.to.fy - camAnim.from.fy) * e,
    };
    dirty = true;
    updateUI();
    if (k >= 1) { const done = camAnim.onDone; camAnim = null; stage.classList.remove('aligning-point'); done?.(); }
    return true;
  }

  function uprightRodRoll(spin=state.spin) {
    const [lat,lon]=picker.dataset.latlon.split(',').map(Number);
    const {normal}=projectLatLon(lat,lon,basisVectors(state.tilt,spin));
    const target=Math.atan2(normal[0],normal[1]);
    const delta=target-(state.roll||0);
    return (state.roll||0)+Math.atan2(Math.sin(delta),Math.cos(delta));
  }

  function resetSelectionCamera() {
    camAnim=null;
    state.zoom=overviewZoom;
    state.focus={...overviewFocus};
    state.observation=0;
    state.roll=0;
    state.gridOnly=0;
  }

  const rodCameraZoom=1.9;
  const rodCamera={
    zoom:rodCameraZoom,
    fx:GLOBE_CENTER.x+(GLOBE_CENTER.x-430)/rodCameraZoom,
    fy:GLOBE_CENTER.y+(GLOBE_CENTER.y-690)/rodCameraZoom,
    observation:1,
  };

  function enterMeasure() {
    if(!stage.classList.contains('has-selection')||stage.classList.contains('aligning-point')||state.measuring)return;
    state.measuring = true;
    stage.classList.add('is-measuring');
    window.dispatchEvent(new Event('globe-mode-change'));
    const spinBefore = state.spin;
    alignToSelected();
    const spinAligned = state.spin;
    state.spin = spinBefore;            // 先还原，让运镜把朝向一起过渡过去
    animateCamera({...rodCamera,spin:spinAligned,roll:uprightRodRoll(spinAligned)},900);
    updateUI();
    dirty = true;
  }
  function exitMeasure() {
    state.measuring = false;
    stage.classList.remove('is-measuring');
    window.dispatchEvent(new Event('globe-mode-change'));
    animateCamera({ zoom: overviewZoom, fx: overviewFocus.x, fy: overviewFocus.y, observation: 0, roll: 0, gridOnly: 0 },900);
    updateUI();
    dirty = true;
  }

  /* ---------- 年轴刻度 ---------- */
  (function buildTicks() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 97; i += 1) {
      const el = document.createElement('i');
      if (i % 8 === 0) el.className = 'major';
      frag.append(el);
    }
    ticks.replaceChildren(frag);
  })();

  /* ---------- 渲染循环 ---------- */
  function frame() {
    stepCamera(performance.now());
    if (dirty) {
      const basis = basisVectors(state.tilt, state.spin);
      if(stage.dataset.viewMode!=='orbit' || state.measuring)sceneRenderer.draw({
        basis: viewBasis(basis),
        sun: rotateView(state.sun),
        tilt: state.tilt,
        spin: state.spin,
        center: GLOBE_CENTER,
        radius: GLOBE_RADIUS,
        radiusPx: GLOBE_RADIUS * pixelScale,
        pxPerLogical: pixelScale,
        sizePx: canvas.width,
        debug: debugMode,
        zoom: state.zoom,
        focus: state.focus,
        observation: state.observation || 0,
        gridOnly: state.gridOnly || 0,
      });
      window.dispatchEvent(new Event('globe-frame'));
      dirty = false;
    }
    requestAnimationFrame(frame);
  }

  // 异步资源（贴图等）到达后必须重绘一次，否则会一直停在首帧的兜底画面
  window.addEventListener('globe-texture-ready', () => { dirty = true; });
  window.addEventListener('view-mode-change', () => { updateUI(); dirty = true; });

  setPhase(state.phase);
  const ok = sceneRenderer.init(canvas);
  layout();
  updateUI();
  window.addEventListener('resize', layout);
  requestAnimationFrame(frame);

  return {
    ok,
    canvas,
    stage,
    get spin() { return state.spin; },
    get tilt() { return AXIAL_TILT_DEG; },
    set spin(v) { setSpin(v); updateUI(); },
    set tilt(v) { /* Axial tilt is fixed; the date timeline is the only seasonal control. */ },
    set debugMode(v) { debugMode = Number(v); dirty = true; },
    redraw() { dirty = true; },
    basis() { return basisVectors(state.tilt, state.spin); },
    refresh() { updateUI(); dirty = true; },
    get pickingMeridian(){return Boolean(state.pickingMeridian);},
    get meridianAligning(){return Boolean(state.meridianAligning);},
    get observationPreviewReady(){
      return stage.dataset.viewMode==='earth'&&!state.measuring&&stage.classList.contains('has-selection')&&
        !stage.classList.contains('aligning-point')&&!stage.classList.contains('awaiting-noon');
    },
    beginMeridianSelection(){
      if(state.measuring)return;
      resetSelectionCamera();
      state.meridianAligning=false;state.pickingMeridian=true;
      state.selectedMeridian=0;
      state.spin=screenToLatLon(0,0,basisVectors(state.tilt,0)).lon;
      picker.dataset.latlon='0,0';
      stage.dataset.meridianState='pending';
      stage.classList.remove('has-selection','awaiting-noon','aligning-point');
      paintPicker();updateUI();dirty=true;
      window.dispatchEvent(new Event('meridian-selection-change'));
    },
    get selectedMeridian(){return state.selectedMeridian??0;},
    previewMeridian(value){
      if(state.measuring||state.meridianAligning)return;
      if(!state.pickingMeridian)resetSelectionCamera();
      state.pickingMeridian=true;
      state.selectedMeridian=Math.max(-180,Math.min(180,Math.round(Number(value)||0)));
      picker.dataset.latlon=`0,${state.selectedMeridian}`;
      stage.dataset.meridianState='pending';
      stage.classList.remove('has-selection','awaiting-noon');
      paintPicker();updateUI();dirty=true;
      window.dispatchEvent(new Event('meridian-selection-change'));
    },
    setMeridian(value){
      if(state.measuring||state.meridianAligning)return;
      state.selectedMeridian=Math.max(-180,Math.min(180,Math.round(Number(value)||0)));
      state.pickingMeridian=false;state.meridianAligning=true;
      picker.dataset.latlon=`0,${state.selectedMeridian}`;
      stage.dataset.meridianState='aligning';
      stage.classList.remove('has-selection','awaiting-noon');
      stage.classList.add('aligning-point');
      animateCamera({zoom:state.zoom,fx:state.focus.x,fy:state.focus.y,spin:noonSpinValue(state.selectedMeridian)},1400,()=>{
        state.meridianAligning=false;stage.dataset.meridianState='confirmed';
        updateUI();dirty=true;
        window.dispatchEvent(new Event('meridian-selection-change'));
      });
      paintPicker();updateUI();dirty=true;
      window.dispatchEvent(new Event('meridian-selection-change'));
    },
    restoreConfirmedMeridian(){
      state.pickingMeridian=false;
      state.spin=noonSpinValue(state.selectedMeridian);
      stage.dataset.meridianState='confirmed';
      updateUI();dirty=true;
    },
    enterMeasure,
    exitMeasure,
    get calculating() { return Boolean(state.calculating); },
    enterCalculation() {
      if (!state.measuring || state.calculating) return;
      state.observationCamera = { ...rodCamera,roll:uprightRodRoll(),gridOnly:0 };
      state.calculating = true;
      stage.classList.add('is-calculating');
      stage.classList.remove('rods-ready');
      animateCamera({...state.observationCamera,gridOnly:1},2000,()=>{
        stage.classList.add('rods-ready');
        window.dispatchEvent(new Event('rods-ready'));
      });
      window.dispatchEvent(new Event('globe-mode-change'));
    },
    exitCalculation() {
      if (!state.calculating) return;
      state.calculating = false;
      stage.classList.remove('is-calculating','rods-ready');
      animateCamera(state.observationCamera,1800);
      window.dispatchEvent(new Event('globe-mode-change'));
    },
    measureArc,
    pointerLatLon(clientX, clientY) {
      const rect = stage.getBoundingClientRect();
      const scale = rect.width / STAGE_W;
      const point = fromStage((clientX - rect.left) / scale, (clientY - rect.top) / scale);
      const nx = (point.x - GLOBE_CENTER.x) / GLOBE_RADIUS;
      const ny = (GLOBE_CENTER.y - point.y) / GLOBE_RADIUS;
      if (nx * nx + ny * ny > 1) return null;
      return screenToLatLon(nx, ny, basisVectors(state.tilt, state.spin));
    },
    centralAngle() {
      const basis = basisVectors(state.tilt, state.spin);
      const sub = subsolarNow(basis);
      const [lat, lon] = picker.dataset.latlon.split(',').map(Number);
      const a = projectLatLon(sub.lat, sub.lon, basis);
      const b = projectLatLon(lat, lon, basis);
      const dot = a.normal.reduce((sum, v, i) => sum + v * b.normal[i], 0);
      const theta = Math.acos(Math.max(-1, Math.min(1, dot)));
      const sin = Math.sin(theta);
      const project = (normal, radius) => toStage({
        x: GLOBE_CENTER.x + normal[0] * GLOBE_RADIUS * radius,
        y: GLOBE_CENTER.y - normal[1] * GLOBE_RADIUS * radius,
      });
      const interpolate = (t) => {
        if (theta < 1e-7) return a.normal;
        const wa = Math.sin((1 - t) * theta) / sin;
        const wb = Math.sin(t * theta) / sin;
        return a.normal.map((v, i) => wa * v + wb * b.normal[i]);
      };
      return {
        center: toStage(GLOBE_CENTER), from: toStage(a), to: toStage(b),
        degrees: theta * 180 / Math.PI,
        arc: Array.from({ length: 33 }, (_, i) => project(interpolate(i / 32), .30)),
        label: project(interpolate(.5), .43),
      };
    },
    get measuring() { return state.measuring; },
    get observationDate(){return dateFromDay(state.year,state.day);},
    set observationDate(value){ /* Fixed to the current local date. */ },
    setObservationDateDuringMeasurement(){return false;},
    get solarModel(){return {version:SOLAR_MODEL_VERSION,year:state.year,day:state.day,days:daysInYear(state.year),declination:declination(state.year,state.day)};},
    get phaseAligned() { return Boolean(state.phaseAligned); },
    noonSpin: noonSpinValue,
    localSolarTime,
    get phase() { return state.phase; },
    set phase(v) { setPhase(v); updateUI(); },
    get subsolarLat() { return subsolarNow(basisVectors(state.tilt, state.spin)).lat; },
    get axisTilt() { return AXIAL_TILT_DEG; },
    R_EARTH_KM,
    limits: { tiltMin: TILT_MIN, tiltMax: TILT_MAX },
    get sun() { return rotateView(state.sun); },
    ready: () => Boolean(ok),
    /** 同步渲染一帧并读回像素（自动化用，避免开 preserveDrawingBuffer） */
    sample(x, y) {
      frameDraw();
      const gl = sceneRenderer.gl();
      if (!gl) return null;
      const px = new Uint8Array(4);
      gl.readPixels(Math.round(x), Math.round(canvas.height - y), 1, 1,
                    gl.RGBA, gl.UNSIGNED_BYTE, px);
      return [px[0], px[1], px[2], px[3]];
    },
    size: () => [canvas.width, canvas.height],
    projectLatLon: (lat, lon) => {const p=projectLatLon(lat,lon,basisVectors(state.tilt,state.spin));return {...rotatePoint(p),normal:rotateView(p.normal)};},
    /** 相机投影参数（逻辑坐标）：光束等装饰层需要与真实渲染的球心、半径、直射点同源，
     *  避免把参考图里的角度写死，也保证运镜过程中自动跟随。 */
    /** 相机投影（舞台逻辑坐标）：装饰层必须按**画布实际位置**换算，
     *  否则会和标记层里那套 (p−focus)·zoom + 舞台中心的写法差出 (19,126) 像素——
     *  球心明明在 (781,324)，按舞台中心算会得到 (800,450)，光束就会绕错点。 */
    camera: () => {
      const sr = stage.getBoundingClientRect();
      const cr = canvas.getBoundingClientRect();
      const scale = sr.width / STAGE_W || 1;
      const cc = {
        x: (cr.left + cr.width / 2 - sr.left) / scale,
        y: (cr.top + cr.height / 2 - sr.top) / scale,
      };
      const b = basisVectors(state.tilt, state.spin);
      const sub = subsolarNow(b);
      const sp = toStage(projectLatLon(sub.lat, sub.lon, b));
      return {
        roll:state.roll||0,gridOnly:state.gridOnly||0,
        zoom: state.zoom,
        focus: { x: state.focus.x, y: state.focus.y },
        centre: toStage(GLOBE_CENTER),
        // 画布 CSS 尺寸与舞台逻辑单位 1:1（球体在画布内半径恰为 GLOBE_RADIUS），
        // 所以屏幕半径只随 zoom 变化，不要再乘画布/逻辑的比值。
        radius: GLOBE_RADIUS * state.zoom,
        subsolar: { lat: sub.lat, lon: sub.lon, x: sp.x, y: sp.y },
      };
    },
  };

  function frameDraw() {
    sceneRenderer.draw({
      basis: viewBasis(basisVectors(state.tilt, state.spin)),
      sun: rotateView(state.sun),
      tilt: state.tilt,
      spin: state.spin,
      center: GLOBE_CENTER,
      radius: GLOBE_RADIUS,
      radiusPx: GLOBE_RADIUS * pixelScale,
      pxPerLogical: pixelScale,
      sizePx: canvas.width,
      debug: debugMode,
      zoom: state.zoom,
      focus: state.focus,
      observation: state.observation || 0,
        gridOnly: state.gridOnly || 0,
    });
  }
}

/** 通用 WebGL 立四边形 + 编译着色器的小工具，两个渲染器共用。 */
export function createGL(canvas, fragSrc, vertSrc) {
  const gl = canvas.getContext('webgl', {
    alpha: true, antialias: true, premultipliedAlpha: true, depth: false,
  });
  if (!gl) return null;
  gl.getExtension('OES_standard_derivatives');

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || 'shader compile failed');
    }
    return sh;
  };

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertSrc));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragSrc));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'link failed');
  }
  gl.useProgram(program);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return { gl, program };
}
