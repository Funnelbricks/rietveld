/* Page behaviour. Without JS every text, image and link is simply there. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 3D comes in after the page itself is ready; the rendered stills hold its place
  const src = document.currentScript.dataset.stage;
  if ($('[data-3d]')) {
    const go = () => import(src).catch(e => console.warn('3D niet geladen', e));
    document.readyState === 'complete' ? go() : addEventListener('load', go);
  }

  // nav: solid after the top, away while scrolling down, back on any scroll up
  const nav = $('.nav'), menu = $('.menu');
  let lastY = scrollY, queued = false;
  const onScroll = () => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false; const y = scrollY, d = y - lastY;
      nav.classList.toggle('solid', y > 40);
      if (Math.abs(d) < 6) return;
      nav.classList.toggle('up', d > 0 && y > 140 && !menu.open); lastY = y;
    });
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  menu.addEventListener('toggle', () => document.body.classList.toggle('locked', menu.open));
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus(); } });
  document.addEventListener('click', e => { if (menu.open && !menu.contains(e.target)) menu.open = false; });

  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); e.target.classList.add('in'); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.rv').forEach(e => io.observe(e));

  // exploded view: the text follows the part that is coming loose
  $$('[data-track]').forEach(t => t.addEventListener('step', e => $$('.steps li', t).forEach((li, i) => li.classList.toggle('on', i === e.detail))));

  // carousel with the new generation
  $$('[data-show]').forEach(box => {
    const card = $('.scard', box), panes = $$('.sp', box), st = $('.s3d', box), word = $('.giant', box), still = $('img', st);
    let i = 0, timer;
    const show = n => {
      i = (n + panes.length) % panes.length; card.classList.add('sw'); clearTimeout(timer);
      panes.forEach((p, k) => { p.classList.toggle('on', k === i); p.inert = k !== i; });
      timer = setTimeout(() => {
        const { m, w } = panes[i].dataset; word.textContent = w;
        still.removeAttribute('srcset'); still.src = still.src.replace(/[^/]+$/, m + '.webp');
        if (st.stage) { st.stage.name = m; st.stage.t = 0; st.dispatchEvent(new Event('redraw')); } else st.dataset['3d'] = m;
        card.classList.remove('sw');
      }, calm ? 0 : 320);
    };
    $('.prev', box).onclick = () => show(i - 1); $('.next', box).onclick = () => show(i + 1);
  });

  $$('[data-rail]').forEach(box => {
    const rail = $('.rail', box), bs = $$('.rb', box);
    const upd = () => { bs[0].disabled = rail.scrollLeft < 8; bs[1].disabled = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 8; };
    bs.forEach(b => b.onclick = () => rail.scrollBy({ left: b.dataset.d * (rail.firstElementChild.offsetWidth + 16) * 2, behavior: calm ? 'auto' : 'smooth' }));
    rail.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();
  });

  // licence plate: capitals only, and dashes where letters and digits meet once it is complete
  const plate = v => { const c = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); return c.length < 6 ? c : c.match(/[A-Z]+|\d+/g).map(g => g.length === 4 ? g.slice(0, 2) + '-' + g.slice(2) : g).join('-'); };
  $$('[data-plate]').forEach(i => i.addEventListener('change', () => i.value = plate(i.value)));

  // contact form: check, then hand over to the visitor's own mail program
  const f = $('[data-form]');
  if (f) {
    const k = new URLSearchParams(location.search).get('kenteken'); if (k) f.elements.kenteken.value = plate(k);
    const rule = {
      naam: v => v ? '' : 'Vul uw naam in.',
      telefoon: v => v.replace(/\D/g, '').length >= 10 ? '' : 'Vul een telefoonnummer van minstens 10 cijfers in.',
      email: v => !v || /^\S+@\S+\.\S+$/.test(v) ? '' : 'Dit e-mailadres klopt niet. Voorbeeld: naam@voorbeeld.nl',
      bericht: v => v ? '' : 'Schrijf kort wat u zoekt of wat er mis is.',
    };
    const test = n => { const el = f.elements[n], m = rule[n](el.value.trim()); $('#e-' + n).textContent = m; m ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'); return !m; };
    Object.keys(rule).forEach(n => f.elements[n].addEventListener('blur', () => f.elements[n].value && test(n)));
    f.addEventListener('submit', e => {
      e.preventDefault();
      const bad = Object.keys(rule).filter(n => !test(n)); if (bad.length) return f.elements[bad[0]].focus();
      const d = Object.fromEntries(new FormData(f)), L = { naam: 'Naam', telefoon: 'Telefoon', email: 'E-mail', onderwerp: 'Onderwerp', kenteken: 'Kenteken', bouwjaar: 'Bouwjaar', motorcode: 'Motorcode' };
      const body = Object.keys(L).filter(n => d[n]).map(n => `${L[n]}: ${d[n]}`).join('\r\n') + `\r\n\r\n${d.bericht}`;
      location.href = `mailto:${f.dataset.mail}?subject=${encodeURIComponent(`Aanvraag ${d.onderwerp}${d.kenteken ? ' ' + d.kenteken : ''}`)}&body=${encodeURIComponent(body)}`;
      $('.status', f).textContent = `Uw e-mailprogramma wordt geopend. Gebeurt er niets? Mail dan naar ${f.dataset.mail} of bel 070 345 12 75.`;
    });
  }
})();
