'use strict';
document.querySelectorAll('button[aria-controls]').forEach(button => {
  button.addEventListener('click', () => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const expanded = button.getAttribute('aria-expanded') === 'true';
    panel.hidden = expanded;
    button.setAttribute('aria-expanded', String(!expanded));
    button.textContent = expanded ? '상세 보기' : '접기';
  });
});

// Hash navigation: supports direct links and browser back/forward.
const views = ['intro', 'projects', 'evidence'];
const heading = document.querySelector('.view-heading');
function renderView() {
  const hash = location.hash.slice(1);
  const view = views.includes(hash) ? hash : 'home';
  document.body.dataset.view = view;
  views.forEach(id => {
    const section = document.getElementById(id);
    section.hidden = view !== 'home' && view !== id;
    section.querySelectorAll('.tab-extra').forEach(el => { el.hidden = view !== id; });
  });
  heading.hidden = view === 'home' || view === 'intro';
  heading.querySelector('h1').textContent = ({projects:'활동과 경험',evidence:'활동 근거'})[view] || '';
  document.querySelectorAll('header a').forEach(link => {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', renderView);
renderView();

function vaultView(){if(location.hash==='#vault')document.getElementById('vault').scrollIntoView()}
window.addEventListener('hashchange',vaultView);vaultView()