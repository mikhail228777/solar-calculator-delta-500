"""Check monitoring and the four adjacent visual updates on a local HTTP build."""
from playwright.sync_api import sync_playwright
import shutil
import sys

url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3084/"
errors = []


def click(page, selector):
    page.locator(selector).first.evaluate("el => el.click()")


def center(page, selector):
    page.locator(selector).evaluate('el => el.scrollIntoView({block:"center",behavior:"instant"})')
    page.wait_for_timeout(220)


def layout(page, w):
    page.set_viewport_size(dict(width=w, height=844))
    page.wait_for_timeout(100)
    assert page.evaluate('document.body.scrollWidth <= innerWidth'), w
    assert page.evaluate("""() => {
      const q = s => document.querySelector(s).getBoundingClientRect();
      const shell = q('.smartphone');
      return Math.abs(shell.height / shell.width - 149/71.5) < .01 &&
        q('#energy-tip').bottom < shell.bottom - 14 &&
        q('#screen-value').right <= q('.day-run').left + 1 &&
        q('.bill-paper').right < innerWidth;
    }"""), w


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                 args=['--enable-unsafe-swiftshader'])
    for motion, width in [('reduce',390),('no-preference',1366)]:
        p = browser.new_page(reduced_motion=motion, viewport=dict(width=width, height=844))
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.set_default_timeout(15000)
        p.route('https://**', lambda r: r.abort())
        if motion == 'reduce':
            p.add_init_script("""const ctx = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(kind,...options) {
              return kind.includes('webgl') ? null : ctx.call(this,kind,...options);
            }""")
        p.goto(url)
        p.evaluate('document.fonts.ready')
        center(p, '.smartphone')
        p.locator('.day-run').click()
        p.wait_for_function("document.querySelector('#chart-hour').valueAsNumber >= 1")
        p.locator('.day-run').click()
        paused = p.locator('#chart-hour').input_value()
        p.wait_for_timeout(580)
        assert paused == p.locator('#chart-hour').input_value()
        p.locator('.day-run').click()
        p.wait_for_function("h=>document.querySelector('#chart-hour').valueAsNumber > h", arg=int(paused))
        p.locator('#chart-hour').press('End')
        assert p.locator('#phone-time').inner_text() == '23:00'
        assert p.locator('#hour-text').inner_text() == '23:00'
        assert not p.locator('.day-run.running').count()
        for key in ['load', 'pv', 'grid', 'bat']:
            click(p, f'[data-channel={key}]')
            assert p.locator(f'[data-channel={key}]').get_attribute('aria-pressed') == 'true'
            assert p.locator('#screen-value').inner_text() == p.locator(f'[data-channel={key}] strong').inner_text()
        click(p, '#cut-power')
        assert p.locator('.blackout.disconnected').count()
        assert p.locator('#grid-kw').inner_text() == 'Нет сети'
        for w in [320,390,767,768,1000,1366,width]:
            layout(p,w)
        click(p, '.grid-toggle')
        assert not p.locator('#cut-power').is_checked()
        assert p.locator('#system-state').inner_text() == 'Сеть подключена'
        click(p, '[data-hour="13"]')
        click(p, '[data-sensor=pv]')
        p.wait_for_timeout(450)
        assert p.locator('#screen-value').inner_text().startswith('4,5')
        assert p.locator('#curve-mark circle:last-child').get_attribute('cy') == '10'
        center(p,'.bill-paper')
        initial = p.locator('#saved-month').inner_text()
        click(p, '.size-options button')
        assert p.locator('#saved-month').inner_text() != initial
        p.locator('#usage-example').press('End')
        assert p.locator('#bill-percent').inner_text().endswith('%')
        center(p, '.macro-study')
        p.locator('.macro-study button').first.click()
        p.keyboard.press('ArrowLeft')
        assert p.locator('#macro-title').inner_text() == 'Крепления'
        p.keyboard.press('ArrowRight')
        assert p.locator('#macro-title').inner_text() == 'Стекло'
        p.keyboard.press('Escape')
        assert not p.locator('#macro').is_visible()
        center(p,'.crew')
        p.locator('.crew .watch').click()
        p.wait_for_function('document.querySelector("#film video").currentTime > .05')
        assert p.locator('#film video').get_attribute('src').endswith('install.mp4')
        p.keyboard.press('Escape')
        p.wait_for_function('!document.querySelector("#film video").hasAttribute("src")')
        center(p,'.villa-orbit')
        if motion == 'reduce':
            assert p.locator('.villa-orbit video').evaluate('v => v.paused && v.currentTime === 0')
            p.locator('.orbit-control').click()
        p.wait_for_function('document.querySelector(".villa-orbit video").currentTime > .05')
        p.locator('.orbit-control').click()
        assert p.locator('.villa-orbit video').evaluate('v=>v.paused')
        click(p,'[data-mode-set=business]')
        assert not p.locator('.villa-orbit').is_visible()
        assert p.locator('.final-photo').is_visible()
        assert 'mode=business' in p.locator('#end-estimate').get_attribute('href')
        layout_ok = p.evaluate('document.body.scrollWidth <= innerWidth')
        assert layout_ok
        click(p,'[data-mode-set=home]')
        assert 'mode=home' in p.locator('#end-estimate').get_attribute('href')
        p.close()
        print(motion, 'OK')
    browser.close()
assert not errors, errors
