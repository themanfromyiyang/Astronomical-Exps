(() => {
  const byId = id => document.getElementById(id);
  const trigger = byId('manualCalculation');
  const form = byId('manualEntry');
  const cells = byId('manualLength');
  const angle = byId('manualAngle');
  const result = byId('manualResult');
  const calculate = byId('manualConfirm');
  const history = byId('manualHistory');
  const dialog = byId('lunarManualDialog');
  const records = byId('manualRecords');
  const previous = byId('manualPreviousPage');
  const next = byId('manualNextPage');
  const storagePrefix = 'lunar-crater-height:manual-record:';
  const pageSize = 3;
  const format = value => value.toLocaleString('zh-CN', {maximumFractionDigits:3});
  let page = 0;
  let formRevision = 0;

  function renderRecords() {
    records.replaceChildren();
    const empty = byId('manualEmpty');
    let keys;
    try {
      keys = Object.keys(localStorage).filter(key => key.startsWith(storagePrefix)).sort();
    } catch {
      empty.hidden = false;
      empty.textContent = '无法读取本地实验记录';
      byId('manualPages').hidden = true;
      return;
    }
    const pages = Math.ceil(keys.length / pageSize);
    page = Math.min(page, Math.max(0, pages - 1));
    const start = page * pageSize;
    for (const [index, key] of keys.slice(start, start + pageSize).entries()) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const record = JSON.parse(raw);
      const number = start + index + 1;
      const card = document.createElement('article');
      card.className = 'lunar-manual-record';
      const title = document.createElement('h3');
      title.textContent = '实验 ' + number;
      const details = document.createElement('p');
      details.textContent = `${format(record.cells)} 格 × ${format(record.cellKm)} km/格 · 输入角 ${format(record.angle)}°`;
      const result = document.createElement('strong');
      result.textContent = `影长 ${format(record.length)} km · 高度差约 ${format(record.height)} km`;
      const image = document.createElement('img');
      image.src = record.image;
      image.alt = `实验 ${number} 的${record.view === 'eyepiece' ? '目镜俯视图' : '环形山剖面'}`;
      card.append(title, details, image, result);
      records.append(card);
    }
    empty.textContent = '暂无手动测量记录';
    empty.hidden = keys.length > 0;
    byId('manualPages').hidden = pages <= 1;
    byId('manualPage').textContent = `${page + 1} / ${pages}`;
    previous.disabled = page === 0;
    next.disabled = page >= pages - 1;
  }

  history.addEventListener('click', () => {
    renderRecords();
    dialog.showModal();
  });
  previous.addEventListener('click', () => { page--; renderRecords(); });
  next.addEventListener('click', () => { page++; renderRecords(); });
  byId('manualClose').addEventListener('click', () => dialog.close());

  function setOpen(open) {
    formRevision++;
    form.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    form.reset();
    result.value = '';
    calculate.textContent = '计算结果';
    calculate.disabled = true;
    document.dispatchEvent(new Event('lunar-manual-visibility'));
  }

  // Request the native panel during the actual user gesture, including repeat taps.
  const keyboard = navigator.virtualKeyboard;
  if (keyboard?.show) {
    for (const field of document.querySelectorAll('input[inputmode]')) {
      field.setAttribute('virtualkeyboardpolicy','manual');
    }
  }
  function requestKeyboard() {
    const rider=location.origin === 'http://localhost:63342' && /Windows/.test(navigator.userAgent);
    const preview=document.documentElement.dataset.windowsKeyboard === 'native';
    if (rider || preview) {
      const endpoint=rider?'http://localhost:18793/windows-touch-keyboard':'/windows-touch-keyboard';
      const request=rider?{body:'show'}:{headers:{'X-Numeric-Input':'show'}};
      fetch(endpoint,{...request,method:'POST',referrerPolicy:'no-referrer'}).then(response => {
        if (!response.ok) console.warn('Windows touch keyboard unavailable', response.status);
      }).catch(error => console.warn('Windows touch keyboard unavailable', error));
    } else if (location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('windows-keyboard')) {
      fetch('/lunar-touch-keyboard', {
        method:'POST', headers:{'X-Lunar-Input':'show'}
      }).then(response => {
        if (!response.ok) console.warn('Windows touch keyboard unavailable', response.status);
      }).catch(error => console.warn('Windows touch keyboard unavailable', error));
    } else {
      keyboard?.show?.();
    }
  }
  document.addEventListener('lunar-numeric-edit',requestKeyboard);
  document.addEventListener('click', event => {
    if (document.documentElement.dataset.windowsKeyboard === 'native') return;
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !['decimal','numeric'].includes(input.inputMode)) return;
    input.focus({preventScroll:true});
    requestKeyboard();
  });
  trigger.addEventListener('click', () => setOpen(form.hidden));
  form.addEventListener('input', () => {
    formRevision++;
    result.value = '';
    calculate.textContent = '计算结果';
    calculate.disabled = !(cells.valueAsNumber > 0 && angle.valueAsNumber > 0 && angle.valueAsNumber < 90);
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.hidden || calculate.disabled) return;
    const cellCount = cells.valueAsNumber;
    const cellKm = Number(byId('manualCellKm').textContent);
    const altitude = angle.valueAsNumber;
    const length = cellCount * cellKm;
    const height = length * Math.tan(altitude * Math.PI / 180);
    if (!Number.isFinite(height)) {
      result.value = '数值超出范围';
      return;
    }
    result.value = format(height) + ' km';
    const revision = formRevision;
    calculate.textContent = '保存中';
    calculate.disabled = true;
    try {
      const key = storagePrefix + Date.now() + ':' + crypto.getRandomValues(new Uint32Array(4)).join('-');
      const image = await window.LunarManualEyepiece.capture();
      if (!image || image === 'data:,') throw new Error('Eyepiece capture unavailable');
      localStorage.setItem(key, JSON.stringify({cells:cellCount, cellKm, angle:altitude, length, height, image, view:'eyepiece'}));
      page = Number.MAX_SAFE_INTEGER;
      if (revision === formRevision) calculate.textContent = '已保存';
    } catch (error) {
      console.warn('Unable to save the lunar measurement', error);
      if (revision === formRevision) {
        calculate.textContent = '保存失败，重试';
        calculate.disabled = false;
      }
    }
  });
  function close() {
    setOpen(false);
    trigger.focus({preventScroll:true});
  }
  byId('manualCancel').addEventListener('click', close);
  form.addEventListener('keydown', event => { if(event.key === 'Escape') close(); });
  document.addEventListener('lunar-measurement-reset', () => setOpen(false));
  byId('height').addEventListener('click', () => setOpen(false));
})();
