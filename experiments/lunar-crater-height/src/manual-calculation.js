(() => {
  const byId = id => document.getElementById(id);
  const trigger = byId('manualCalculation');
  const form = byId('manualEntry');
  const cells = byId('manualLength');
  const angle = byId('manualAngle');
  const result = byId('manualResult');
  const calculate = byId('manualConfirm');

  function setOpen(open) {
    form.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    form.reset();
    result.value = '';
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
  document.addEventListener('click', event => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !['decimal','numeric'].includes(input.inputMode)) return;
    input.focus({preventScroll:true});
    if (location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('windows-keyboard')) {
      fetch('/lunar-touch-keyboard', {
        method:'POST', headers:{'X-Lunar-Input':'show'}
      }).then(response => {
        if (!response.ok) console.warn('Windows touch keyboard unavailable', response.status);
      }).catch(error => console.warn('Windows touch keyboard unavailable', error));
    } else {
      keyboard?.show?.();
    }
  });
  trigger.addEventListener('click', () => setOpen(form.hidden));
  form.addEventListener('input', () => {
    result.value = '';
    calculate.disabled = !(cells.valueAsNumber > 0 && angle.valueAsNumber > 0 && angle.valueAsNumber < 90);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (form.hidden || calculate.disabled) return;
    const length = cells.valueAsNumber * Number(byId('manualCellKm').textContent);
    const height = length * Math.tan(angle.valueAsNumber * Math.PI / 180);
    result.value = Number.isFinite(height) ? 'Δh ≈ ' + height.toLocaleString('zh-CN',{maximumFractionDigits:3}) + ' km' : '数值超出范围';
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
