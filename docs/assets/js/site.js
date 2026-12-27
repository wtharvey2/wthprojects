// Behaviour for wthprojects.com. No libraries, no tracking.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const body = document.body;
  const header = $('.site-header');
  const onResize = [];
  let timer;
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => onResize.forEach(f => f()), 120); });
  const every = f => { f(); onResize.push(f); };
  const press = (el, f) => {
    if (!el) return;
    el.addEventListener('click', e => { e.preventDefault(); f(); });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } });
  };

  // ---------- Header: switch to the menu button when the links do not fit ----------
  const width = s => { const e = $(s); return e ? parseFloat(getComputedStyle(e).width) || 0 : 0; };
  const fitHeader = () => {
    body.classList.remove('mobile-style-nav', 'move-social', 'hide-tagline');
    const gap = innerWidth / 100 * (innerWidth <= 1024 ? 1.5 : 1);
    const room = width('.site-header') - width('.nav-toggle') - width('.header-social-icons-right') - gap * 2;
    const logo = width('.site-branding h1');
    if (logo + width('#mainNavigation') + gap > room) body.classList.add('mobile-style-nav');
    if (logo > room) body.classList.add('move-social');
    header.classList.add('show');
  };
  every(fitHeader);

  // The header floats above the page, so push the content down by its height.
  const main = $('.main-content');
  const padMain = () => { if (!body.classList.contains('collection-type-index')) main.style.paddingTop = header.offsetHeight + 'px'; };
  every(padMain);
  // Text widths change once the fonts arrive.
  document.fonts.ready.then(() => { fitHeader(); padMain(); });

  // Hide the header when scrolling down and bring it back when scrolling up.
  let lastY = scrollY;
  addEventListener('scroll', () => {
    if (body.classList.contains('nav-open')) return;
    const y = Math.max(0, scrollY);
    if (y > lastY) header.classList.add('hide-header');
    if (y < lastY || y === 0) header.classList.remove('hide-header');
    lastY = y;
  }, { passive: true });

  // ---------- Phone menu ----------
  const toggle = $('.nav-toggle');
  const setMenu = open => { body.classList.toggle('nav-open', open); toggle.setAttribute('aria-expanded', open); };
  press(toggle, () => setMenu(!body.classList.contains('nav-open')));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  // ---------- Home page picture switcher ----------
  const index = $('.index-gallery-wrapper');
  if (index) {
    const nav = $('.collection-nav', index), wrap = $('.collection-nav-desc-wrapper', index);
    const pics = $$('.image-container[data-url-id]', index);
    let current = 0, clock, shown;
    // Every fade starts from what is on screen now, so changing quickly between links stays smooth.
    const show = id => {
      if (id === shown) return;
      shown = id;
      const imgs = pics.map(p => $('img', p)), from = imgs.map(i => getComputedStyle(i).opacity);
      $$('[data-url-id]', index).forEach(e => e.classList.toggle('active', e.dataset.urlId === id));
      imgs.forEach((img, i) => img.animate({ opacity: [from[i], pics[i].dataset.urlId === id ? 1 : 0] }, { duration: 1200, easing: 'ease-in-out' }));
    };
    const play = () => {
      clearInterval(clock);
      clock = setInterval(() => { current = (current + 1) % pics.length; show(pics[current].dataset.urlId); }, 5000);
    };
    nav.addEventListener('mouseover', e => {
      const item = e.target.closest('.collection-nav-item');
      if (item) { clearInterval(clock); show(item.dataset.urlId); }
    });
    nav.addEventListener('mouseleave', () => { show(pics[current].dataset.urlId); play(); });
    every(() => {
      index.style.height = innerHeight + 'px';
      nav.style.cssText = '';
      const tall = nav.offsetHeight > innerHeight - header.offsetHeight - innerWidth * 0.04;
      wrap.classList.toggle('too-tall', tall);
      if (tall) nav.style.cssText = `top:${header.offsetHeight}px;bottom:auto;padding-bottom:4vw`;
      wrap.classList.add('show');
    });
    show(pics[0].dataset.urlId);
    play();
  }

  // ---------- Galleries ----------
  $$('.sqs-gallery-container[data-autoplay]').forEach(box => {
    const stack = $('.sqs-gallery-design-stacked', box);
    const row = $('.sqs-gallery > .sqs-wrapper', box);
    const thumbs = $('.sqs-gallery-thumbnails .sqs-wrapper', box.closest('.gallery-block'));
    const slides = [...(stack || row).children];
    let n = 0, clock;
    const go = to => {
      n = (to + slides.length) % slides.length;
      slides.forEach((s, i) => { s.classList.toggle('sqs-active-slide', i === n); s.setAttribute('aria-hidden', i !== n); });
      if (row) {
        const spare = (row.parentElement.clientWidth - slides[n].offsetWidth) / 2;
        row.style.left = Math.min(0, spare) - slides[n].offsetLeft + 'px';
      }
      if (thumbs) {
        const items = [...thumbs.children], view = thumbs.parentElement.clientWidth;
        items.forEach((t, i) => t.classList.toggle('sqs-active-slide', i === n));
        const centred = view / 2 - items[n].offsetLeft - items[n].offsetWidth / 2;
        thumbs.style.left = Math.max(Math.min(0, view - thumbs.offsetWidth), Math.min(0, centred)) + 'px';
      }
    };
    const play = () => { clearInterval(clock); clock = setInterval(() => go(n + 1), box.dataset.autoplay * 1000); };
    const jump = to => { go(to); play(); };
    press($('.previous', box), () => jump(n - 1));
    press($('.next', box), () => jump(n + 1));
    if (thumbs) [...thumbs.children].forEach((t, i) => press(t, () => jump(i)));
    // Swipe on touch screens
    const area = $('.sqs-gallery', box);
    let x0 = 0;
    area.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    area.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) jump(n + (dx < 0 ? 1 : -1));
    });
    every(() => go(n));
    play();
  });

  // ---------- Videos ----------
  // YouTube and Livestream players with their own cover picture load when clicked.
  $$('.sqs-video-wrapper[data-embed]').forEach(w => {
    press($('.sqs-video-overlay', w), () => {
      const f = document.createElement('iframe');
      f.title = w.dataset.title;
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.src = w.dataset.embed;
      w.replaceChildren(f);
    });
  });
  // Videos stored on this site
  $$('.site-video').forEach(box => {
    const video = $('video', box), button = $('button', box);
    button.addEventListener('click', () => video.play());
    video.addEventListener('play', () => { button.hidden = true; });
  });

  // ---------- Contact forms: open the visitor's own email app ----------
  // The address comes from the email icon in the page header.
  $$('form[data-subject]').forEach(form => {
    const address = $('.SocialLinks-link.email').getAttribute('href');
    const note = $('.form-note', form.parentElement);
    const link = $('a', note);
    link.href = address;
    link.textContent = address.replace('mailto:', '');
    const boxes = $$('input[type=checkbox]', form);
    const checkBoxes = () => {
      if (boxes.length) boxes[0].setCustomValidity(boxes.some(b => b.checked) ? '' : 'Please choose at least one option.');
    };
    boxes.forEach(b => b.addEventListener('change', checkBoxes));
    checkBoxes();
    form.addEventListener('submit', e => {
      e.preventDefault();
      const data = new FormData(form);
      const lines = [...new Set(data.keys())].map(k => `${k}: ${data.getAll(k).join(', ')}`);
      link.href = `${address}?subject=${encodeURIComponent(form.dataset.subject)}&body=${encodeURIComponent(lines.join('\r\n\r\n'))}`;
      note.hidden = false;
      location.href = link.href;
    });
  });
})();
