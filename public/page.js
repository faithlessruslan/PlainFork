(() => {
  const header = document.getElementById('site-head');
  const menuBtn = document.getElementById('page-menu-btn');
  const mobileNav = document.getElementById('page-mobile-nav');
  const path = location.pathname.replace(/\/+$/, '') || '/';

  document.querySelectorAll('.nav a, .mobile-nav a').forEach((link) => {
    const href = link.getAttribute('href');
    if (href === path) link.setAttribute('aria-current', 'page');
  });

  if (header) {
    const setHeader = () => header.classList.toggle('scrolled', window.scrollY > 8);
    setHeader();
    window.addEventListener('scroll', setHeader, { passive: true });
  }

  if (!menuBtn || !mobileNav) return;

  const setMenu = (open) => {
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    mobileNav.hidden = !open;
    if (open) {
      const first = mobileNav.querySelector('a');
      if (first) first.focus({ preventScroll: true });
    }
  };

  menuBtn.addEventListener('click', () => {
    setMenu(menuBtn.getAttribute('aria-expanded') !== 'true');
  });

  mobileNav.addEventListener('click', (event) => {
    if (!event.target.closest('a')) return;
    setMenu(false);
    menuBtn.focus({ preventScroll: true });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menuBtn.focus();
    }
  });

  document.addEventListener('click', (event) => {
    if (menuBtn.getAttribute('aria-expanded') !== 'true') return;
    if (!header.contains(event.target)) setMenu(false);
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 1000 && menuBtn.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
    }
  });
})();
