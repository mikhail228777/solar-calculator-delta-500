// Переключатель черновых версий. Каждая открывается в режиме «Для дома», настройки других версий ей не мешают.
{
  const now = Number(document.currentScript.dataset.version);
  const total = 9;
  try {
    if (sessionStorage.getItem('versiya') !== String(now)) {
      sessionStorage.setItem('versiya', now);
      for (const key of ['zt-mode', 'zt-ab', 'zt-last']) localStorage.removeItem(key);
      for (const key of ['zt-quiz', 'zt-address', 'zt-point']) sessionStorage.removeItem(key);
    }
  } catch { /* storage is optional */ }
  addEventListener('DOMContentLoaded', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const link = (n, text, label) => `<a href="../${n ? n + '/' : ''}" aria-label="${label}">${text}</a>`;
    root.innerHTML = `<style>
      nav{display:flex;background:#0b1a13;font:600 14px/1 system-ui,sans-serif}
      a{display:grid;place-items:center;height:44px;color:#fff;text-decoration:none}
      a:hover{background:#0d5c3d}a:focus-visible{outline:2px solid #fff;outline-offset:-4px}
      @media(min-width:768px){nav{position:fixed;z-index:9000;left:0;top:50%;translate:0 -50%;width:36px;flex-direction:column;border-radius:0 10px 10px 0;overflow:hidden;box-shadow:0 0 0 1px #ffffff40}}
      @media(max-width:767px){nav{padding:8px 16px 92px}a{flex:1;font-size:17px;min-height:48px}}
      @media print{nav{display:none}}
    </style><nav aria-label="Версии сайта">${link(now > 1 ? now - 1 : total, '‹', 'Предыдущая версия')}${link(0, now + '/' + total, 'Версия ' + now + ', показать все')}${link(now < total ? now + 1 : 1, '›', 'Следующая версия')}</nav>`;
    document.body.append(host);
  });
}
