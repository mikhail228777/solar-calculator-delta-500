"""Check the first-screen controls, reversible sunset and manual override on a local build."""
import shutil
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3084/'
errors = []


def scroll(page, y):
    page.evaluate("""async y => {
      scrollTo({top:y, behavior:'instant'});
      for (let i=0;i<3;i++) await new Promise(requestAnimationFrame);
    }""", y)


def state(page, expected):
    assert page.locator(f'[data-light={expected}][aria-pressed=true]').count() == 1
    assert page.locator(f'.energy-{expected}').get_attribute('aria-hidden') == 'false'
    assert page.locator('.roof-point').get_attribute('href') == (
        '#equipment' if expected == 'day' else '#system')


def controls(page):
    assert page.locator('.scene-switch button').all_inner_texts() == ['День', 'Ночь']
    checks = page.evaluate("""() => {
      const q = s=>document.querySelector(s), box=s=>q(s).getBoundingClientRect();
      const c=box('.estate-controls');
      const separate=s=>{ const r=box(s);return r.right<=c.left||r.left>=c.right||r.bottom<=c.top||r.top>=c.bottom; };
      const usable=b=>{
        const r=b.getBoundingClientRect();
        return r.height>=44 && r.width>=44 && b.scrollWidth<=b.clientWidth+1 &&
          b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      };
      return { clear:['.station-intro','.energy-tile','.roof-point','#chat-fab'].every(separate),
        buttons:[...document.querySelectorAll('.estate-controls button')].every(usable),
        width:document.body.scrollWidth<=innerWidth };
    }""")
    assert all(checks.values()), (page.viewport_size, checks)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--disable-webgl'])
    for w, h in [(390, 844), (1366, 768)]:
        page = browser.new_page(viewport=dict(width=w, height=h), has_touch=w<768, is_mobile=w<768)
        page.route('https://**', lambda route: route.abort())
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url)
        page.wait_for_function("document.querySelector('.evening').naturalWidth>0")
        page.evaluate('document.fonts.ready')
        page.wait_for_selector('.lift-source', state='attached')
        page.wait_for_timeout(1100)
        controls(page)
        state(page, 'day')
        end = min(120, h*.16)
        scroll(page, (end+8)/2)
        opacity = page.locator('.evening').evaluate('el => +getComputedStyle(el).opacity')
        assert .44 < opacity < .56, opacity
        scroll(page, end)
        state(page, 'night')
        assert page.locator('.roof-point').evaluate('el=>getComputedStyle(el).pointerEvents') != 'none'
        assert page.locator('.delta-model').evaluate('el=>+el.style.opacity') == 0
        assert page.locator('.delta-still').is_hidden()
        scroll(page, 0)
        state(page, 'day')
        page.emulate_media(reduced_motion='reduce')
        scroll(page, end)
        state(page, 'day')
        page.emulate_media(reduced_motion='no-preference')
        scroll(page, end+4)
        state(page, 'night')
        day, night = page.locator('[data-light=day]'), page.locator('[data-light=night]')
        day.tap() if w < 768 else day.click()
        scroll(page, 0)
        scroll(page, end+10)
        state(page, 'day')
        night.press('Enter')
        scroll(page, 0)
        state(page, 'night')
        page.locator('.compare-roof').click()
        assert 'Вернуть панели' in page.inner_text('.compare-roof')
        page.locator('.compare-roof').click()
        assert 'Убрать панели' in page.inner_text('.compare-roof')
        page.locator('header [data-mode-set=business]').click()
        assert page.locator('.estate-controls').is_hidden()
        assert not page.locator('body.night-view').count()
        page.locator('header [data-mode-set=home]').click()
        state(page, 'night')
        page.emulate_media(reduced_motion='reduce')
        for width, height in ([(320,568),(360,640),(375,667),(430,932),(767,900)] if w<768 else
                              [(768,1024),(1024,690),(1100,630),(1199,768),(1200,820),(1280,600),(1920,1080)]):
            page.set_viewport_size(dict(width=width,height=height))
            scroll(page, 0)
            controls(page)
        print(w, 'sunset, reversal, controls, manual choice, reduced motion and responsive layout OK')
        page.close()
    assert not errors, errors
    browser.close()
