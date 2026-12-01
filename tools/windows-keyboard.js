// Loaded by the Windows loopback preview. Capture clicks on newly created fields too.
document.documentElement.dataset.windowsKeyboard = 'native';
document.addEventListener('click', async event => {
  const input = event.composedPath()[0];
  if (!event.isTrusted || !(input instanceof HTMLInputElement) || input.disabled || input.readOnly) return;
  if (!input.matches('input[type=number], input[data-numeric], input[data-longitude], input[inputmode=numeric], input[inputmode=decimal]')) return;
  input.focus({ preventScroll: true });
  navigator.virtualKeyboard?.show();
  try {
    const response = await fetch('/windows-touch-keyboard', {
      method: 'POST', headers: { 'X-Numeric-Input': 'show' }
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
  } catch (error) {
    console.warn('Windows touch keyboard unavailable', error);
  }
}, true);
