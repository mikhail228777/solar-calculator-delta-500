// A/B test. ?ab=a, ?ab=b or ?ab=c opens that version and keeps it for the visitor, calculator included.
// a: the page as it is. b: attention on the calculation. c: closer look at the work and the prices.
(() => {
  // Yandex Metrika counter number. Until it is set nothing is loaded and nothing is counted.
  const COUNTER_ID = 0;
  // true: newcomers without ?ab in the link are divided equally between the versions in SHARE.
  const SPLIT = false;
  const SHARE = ['a', 'b'];

  const known = version => ['a', 'b', 'c'].includes(version);
  const store = {
    get: () => { try { return localStorage.getItem('zt-ab'); } catch { return null; } },
    set: value => { try { localStorage.setItem('zt-ab', value); } catch { /* storage is optional */ } }
  };
  let version = new URLSearchParams(location.search).get('ab');
  if (known(version)) store.set(version);
  else {
    version = store.get();
    if (!known(version)) {
      version = SPLIT ? SHARE[Math.floor(Math.random() * SHARE.length)] : 'a';
      if (SPLIT) store.set(version);
    }
  }
  document.documentElement.dataset.ab = version;

  if (COUNTER_ID) {
    window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); };
    window.ym.l = Date.now();
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://mc.yandex.ru/metrika/tag.js';
    document.head.append(tag);
    window.ym(COUNTER_ID, 'init', { clickmap: true, trackLinks: true, accurateTrackBounce: true, params: { ab: version } });
  }
  window.ztGoal = name => {
    if (COUNTER_ID) window.ym(COUNTER_ID, 'reachGoal', name, { ab: version });
    window.dispatchEvent(new CustomEvent('zt-goal', { detail: { name, ab: version } }));
  };
})();
