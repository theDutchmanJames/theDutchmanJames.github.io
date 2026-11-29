// Keeps versions, release dates, release-note links and download files current.
// The page is built with the release data of its last publish; this asks GitHub for the newest
// release when the page opens and updates every element marked with data-live.
// Answers are kept for 10 minutes per browser, so a visitor stays far below GitHub's limit
// of 60 requests an hour. If GitHub can't be reached, the built page simply stays as it is.
(() => {
  const marked = document.querySelectorAll('[data-live-app]');
  if (!marked.length) return;
  const apps = [...new Set([...marked].map(el => el.dataset.liveApp))];
  const KEY = 'sf-releases-v1', MAX_AGE = 10 * 60 * 1000;
  const fmt = d => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Amsterdam' }).format(new Date(d));
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const readCache = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const writeCache = c => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode */ } };

  async function latest(name, cache) {
    const hit = cache[name];
    if (hit && Date.now() - hit.at < MAX_AGE) return hit.release;
    const r = await fetch(`https://api.github.com/repos/theDutchmanJames/SlotForge${name}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw Error(r.status);
    const j = await r.json();
    const release = { tag: j.tag_name, publishedAt: j.published_at, url: j.html_url, assets: j.assets.map(a => ({ name: a.name, url: a.browser_download_url, size: a.size })) };
    cache[name] = { at: Date.now(), release };
    return release;
  }

  // Same rules as scripts/build.mjs (classifyAsset, assetLabel).
  const platformOf = f => /\.exe$/i.test(f) ? 'Windows' : /(?:mac|universal).*\.(?:dmg|zip)$/i.test(f) ? 'macOS' : /\.(?:deb|AppImage)$/i.test(f) ? 'Linux' : null;
  function label(f) {
    const arch = /arm64/i.test(f) ? 'ARM64' : /universal|Timing-.+-mac\./i.test(f) ? 'Intel + Apple Silicon' : /mac-x64/i.test(f) ? 'Intel' : /amd64|x86_64|x64/i.test(f) ? 'Intel / AMD 64-bit' : '';
    const type = /-complete\.zip$/i.test(f) ? 'Complete package' : /Setup[^/]*\.exe$/i.test(f) ? 'Installer' : /\.exe$/i.test(f) ? 'Portable app' : /\.dmg$/i.test(f) ? 'Disk image' : /\.zip$/i.test(f) ? 'App ZIP' : /\.deb$/i.test(f) ? 'Debian package' : 'AppImage';
    return type + (arch ? ' · ' + arch : '');
  }

  function apply(name, rel) {
    for (const el of document.querySelectorAll(`[data-live-app="${name}"]`)) {
      const what = el.dataset.live;
      if (what === 'tag') el.textContent = rel.tag;
      else if (what === 'date') el.textContent = fmt(rel.publishedAt);
      else if (what === 'url') el.href = rel.url;
      else if (what === 'tower') { el.dataset.published = rel.publishedAt; el.querySelector('.ht-time').textContent = rel.tag; el.querySelector('.ht-date').textContent = fmt(rel.publishedAt); el.querySelector('.ht-link').href = rel.url; el.querySelector('.sf-sr').textContent = `${name} ${rel.tag} release notes`; }
      else if (what === 'panel') {
        const files = rel.assets.filter(a => platformOf(a.name) === el.dataset.platformPanel);
        el.querySelector('[data-live-files]').hidden = !files.length;
        el.querySelector('[data-live-missing]').hidden = !!files.length;
        el.querySelector('.download-files').innerHTML = files.map(a => `<a class="download-file" href="${esc(a.url)}"><span><strong>${esc(label(a.name))}</strong><small>${esc(a.name)}</small></span><span class="file-size">${Math.round(a.size / 1048576)} MB ↓</span></a>`).join('');
      }
    }
  }

  // Homepage tower: newest first, with each app's gap to the newest in days.
  function sortTower() {
    const list = document.querySelector('.hb-tower');
    if (!list) return;
    const rows = [...list.children].sort((a, b) => new Date(b.dataset.published) - new Date(a.dataset.published));
    const first = new Date(rows[0].dataset.published);
    rows.forEach((li, i) => {
      const gap = Math.round((first - new Date(li.dataset.published)) / 864e5);
      li.querySelector('.ht-pos').textContent = i + 1;
      const chip = li.querySelector('.ht-chip');
      chip.className = 'ht-chip' + (i === 0 ? ' best' : gap === 0 ? ' up' : '');
      chip.textContent = i === 0 ? 'Newest' : gap === 0 ? 'Same day' : `+${gap} days`;
      list.append(li);
    });
  }

  (async () => {
    const cache = readCache();
    const results = await Promise.allSettled(apps.map(n => latest(n, cache).then(r => apply(n, r))));
    writeCache(cache);
    if (results.some(r => r.status === 'fulfilled')) sortTower();
  })();
})();
