// Design behaviour on top of site.js: the Apps menu, the header download button, the releases toggle.
(() => {
 'use strict';
 const header = document.querySelector('.site-header');
 // Apps menu: a disclosure button; closes on Escape, outside click or after choosing an app.
 const toggle = document.querySelector('.apps-toggle'), menu = document.getElementById('apps-menu');
 if (toggle && menu) {
  const set = open => {toggle.setAttribute('aria-expanded', String(open)); header.classList.toggle('apps-open', open);};
  toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', e => {if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {set(false); toggle.focus();}});
  document.addEventListener('click', e => {if (!e.target.closest('.apps-menu, .apps-toggle')) set(false);});
  menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => set(false)));
 }
 // Header gets a hairline once the page scrolls.
 const onScroll = () => header.classList.toggle('is-scrolled', scrollY > 8);
 addEventListener('scroll', onScroll, {passive: true}); onScroll();
 // App pages: the header's Download button appears once the hero's own button is out of view.
 const heroActions = document.querySelector('.hero-actions'), downloads = document.getElementById('downloads');
 if (heroActions && downloads && 'IntersectionObserver' in window) {
  let past = false, at = false;
  const update = () => header.classList.toggle('show-download', past && !at);
  new IntersectionObserver(([e]) => {past = !e.isIntersecting && e.boundingClientRect.top < 0; update();}).observe(heroActions);
  new IntersectionObserver(([e]) => {at = e.isIntersecting; update();}).observe(downloads);
 }
 // Latest releases: four rows, the rest on request.
 const more = document.querySelector('.releases-more'), list = document.querySelector('.releases');
 if (more && list) more.addEventListener('click', () => {const open = list.classList.toggle('is-open'); more.setAttribute('aria-expanded', String(open)); more.textContent = open ? 'Show fewer' : 'Show all nine';});
})();
