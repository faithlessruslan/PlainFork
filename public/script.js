(() => {
  const header = document.getElementById('site-head');
  const menuBtn = document.getElementById('menu-btn');
  const mobileNav = document.getElementById('mobile-nav');
  const copyBtn = document.getElementById('copy-btn');
  const snippet = document.getElementById('snippet');
  const codeTitle = document.getElementById('code-title');
  const modes = [...document.querySelectorAll('.mode')];
  const year = document.getElementById('year');

  if (year) year.textContent = String(new Date().getFullYear());

  /* header state */
  const setHeader = () => {
    header.classList.toggle('scrolled', window.scrollY > 8);
  };
  setHeader();
  window.addEventListener('scroll', setHeader, { passive: true });

  /* mobile menu */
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

  /* reveal on scroll */
  const reveals = [...document.querySelectorAll('.reveal')];
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach((el) => observer.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-in'));
  }

  /* API / MCP switch */
  const snippets = {
    api: {
      title: 'POST /v1/check',
      label: 'API example',
      html: `<span class="c-dim">curl</span> https://api.plainfork.com/v1/check \\
  -H <span class="c-str">"Authorization: Bearer tg_live_..."</span> \\
  -d <span class="c-str">'{"text":"The system usually caches."}'</span>`,
    },
    mcp: {
      title: 'mcp config',
      label: 'MCP configuration example',
      html: `<span class="c-dim">{</span>
  <span class="c-key">"mcpServers"</span>: {
    <span class="c-key">"plainfork"</span>: {
      <span class="c-key">"url"</span>: <span class="c-str">"https://api.plainfork.com/mcp"</span>
    }
  }
<span class="c-dim">}</span>`,
    },
  };

  const setMode = (mode) => {
    const data = snippets[mode];
    if (!data) return;
    modes.forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    codeTitle.textContent = data.title;
    snippet.setAttribute('aria-label', data.label);
    snippet.innerHTML = `<code>${data.html}</code>`;
    copyBtn.textContent = 'Copy';
  };

  modes.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  /* copy */
  let copyTimer;
  const fallbackCopy = (text) => {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
    } finally {
      area.remove();
    }
  };

  copyBtn.addEventListener('click', async () => {
    const text = snippet.textContent;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        fallbackCopy(text);
      }
      copyBtn.textContent = 'Copied';
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1800);
    } catch {
      fallbackCopy(text);
      copyBtn.textContent = 'Copied';
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1800);
    }
  });
})();
