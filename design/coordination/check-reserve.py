"""Run against the static site over HTTP with Playwright and system Chromium."""
import shutil
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3084/'
errors = []


def click(page, selector):
    page.locator(selector).evaluate('el => el.click()')


def viewport(page, width):
    page.set_viewport_size(dict(width=width, height=844))
    page.wait_for_timeout(120)
    assert page.evaluate('document.body.scrollWidth <= innerWidth'), width
    for target in ['.plant-room button', '.grid-toggle', '.view-switch', '#devices label', '#charge-profile']:
        assert page.locator(target).evaluate_all('''nodes => nodes.every(n => {
          const box = n.getBoundingClientRect();
          return !box.width || (box.x >= 0 && box.right <= innerWidth + 1 && n.scrollWidth <= n.clientWidth + 1)
        })'''), (width, target)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                 args=['--enable-unsafe-swiftshader'])
    for motion in ['reduce', 'no-preference']:
        p = browser.new_page(reduced_motion=motion, viewport=dict(width=390, height=844))
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.route('https://**', lambda r: r.abort())
        p.set_default_timeout(22000)
        if motion == 'reduce':
            p.add_init_script("""const context = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(kind,...args) {
              return kind.includes('webgl') ? null : context.call(this,kind,...args);
            }""")
        p.goto(url)
        p.evaluate('document.fonts.ready')
        click(p, 'button[data-view=room]')
        assert p.locator('.plant-room').is_visible()
        for mode in ('night', 'outage', 'day'):
            click(p, f'[data-flow-set={mode}]')
            assert p.locator('#system').get_attribute('data-flow') == mode
        click(p, '[data-part="2"]')
        assert p.locator('.system-parts details:last-child').get_attribute('open') is not None
        click(p, '.system-parts details:first-child summary')
        p.wait_for_selector('.system-plan', state='visible')
        click(p, 'button[data-view=room]')
        p.locator('.grid-toggle').evaluate('el=>el.scrollIntoView({block:"center",behavior:"instant"})')
        p.wait_for_timeout(300)
        p.locator('.grid-toggle').click()
        assert p.locator('#cut-power').is_checked()
        assert p.locator('.blackout.disconnected .street-lights rect').count() >= 40
        assert p.locator('.power-state').inner_text() == 'Дом на резерве'
        click(p, '.grid-toggle')
        assert p.locator('.power-state').inner_text() == 'Сеть работает'
        p.locator('.reserve-result').evaluate('el=>el.scrollIntoView({block:"center",behavior:"instant"})')
        before = p.locator('#hours').inner_text()
        click(p, '[data-battery=chart]')
        assert p.locator('#charge-profile').is_visible()
        assert p.locator('#hours').inner_text() == before
        for width in (320,390,767,768,1024,1366):
            viewport(p, width)
        click(p, '[name=storage][value="30"]')
        assert '2 сут. 21 ч' in p.locator('#hours').inner_text()
        assert '88%' in p.locator('#charge-status').inner_text()
        click(p, '[name=storage][value="15"]')
        assert p.locator('#hours').inner_text() != before
        click(p, '[data-battery=photo]')
        assert p.locator('.reserve-preview > img').get_attribute('src').endswith('opt.webp')
        click(p, '[data-mode-set=business]')
        assert not p.locator('.blackout').is_visible() and not p.locator('.battery').is_visible()
        click(p, '[data-mode-set=home]')
        assert p.locator('.blackout').is_visible()
        p.close()
        print(motion, 'OK')
    browser.close()
assert not errors, errors
