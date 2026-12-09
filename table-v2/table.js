'use strict';
const account = document.querySelector('.account');
const button = document.querySelector('#total');
const panel = document.querySelector('#breakdown');
let pinned = false;
function show(open) {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
}
account.addEventListener('pointerenter', (event) => {
  if (event.pointerType === 'mouse') show(true);
});
account.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse' && !pinned) show(false);
});
button.addEventListener('click', () => {
  pinned = !pinned;
  show(pinned);
});
document.addEventListener('pointerdown', (event) => {
  if (!account.contains(event.target)) { pinned = false; show(false); }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !panel.hidden) {
    pinned = false;
    show(false);
    if (account.contains(document.activeElement)) button.focus();
  }
});
