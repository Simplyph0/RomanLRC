/* Page settings kept in cookies for a year, one JSON cookie per page plus one shared by all pages.
   Public domain (Unlicense). Browser global `Settings`. */
const Settings = {
  read(name) {
    try { return JSON.parse(decodeURIComponent(document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))[1])) || {}; } catch (e) { return {}; }
  },
  write(name, value) { document.cookie = `${name}=${encodeURIComponent(JSON.stringify(value))}; max-age=31536000; SameSite=Lax`; },
  /* Restore the form controls with these ids and save them whenever one changes. */
  bind(name, ids) {
    const els = ids.map(id => document.getElementById(id)), saved = Settings.read(name);
    for (const e of els) {
      if (e.type === 'checkbox') { if (typeof saved[e.id] === 'boolean') e.checked = saved[e.id]; }
      else if ([...e.options].some(o => o.value === saved[e.id])) e.value = saved[e.id];
      e.addEventListener('change', () => Settings.write(name, Object.fromEntries(els.map(x => [x.id, x.type === 'checkbox' ? x.checked : x.value]))));
    }
  },
};
