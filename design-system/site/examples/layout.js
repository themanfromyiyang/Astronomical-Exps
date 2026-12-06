const toggle = document.getElementById('parameters');
const panel = document.getElementById('settings');
const close = document.getElementById('close-settings');
const output = document.getElementById('observation');
let observations = 0;

function setOpen(open) {
  panel.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
}

toggle.addEventListener('click', () => setOpen(panel.hidden));
close.addEventListener('click', () => { setOpen(false); toggle.focus(); });
document.getElementById('start').addEventListener('click', () => {
  observations++;
  output.textContent = '观测已开始 · 第 ' + observations + ' 次';
});
