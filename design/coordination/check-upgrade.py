"""Cross-check the two offers, bill caps, interactive supply diagram and PDF links."""
import shutil
import sys
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3084/'
errors = []


def number(page, selector):
    return int(''.join(c for c in page.inner_text(selector) if c.isdigit()))


def check_bounds(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    for selector in ('.sky-options', '.shop-load', '.capital', '.place-intro',
                     '.macro-study', '.right-size', '.receipt', '#charge-profile'):
        assert page.locator(selector).evaluate('''e => {
          const r=e.getBoundingClientRect();
          return !r.width || (r.left>=0 && r.right<=innerWidth+1 && e.scrollWidth<=e.clientWidth+1);
        }'''), selector
    assert page.evaluate('''() => [...document.querySelectorAll('a[href^="#"]')].every(a => {
        if (!a.offsetWidth || a.hash === '') return true;
        const target = document.getElementById(a.hash.slice(1));
        return target && target.getClientRects().length;
    })'''), 'Visible links must lead to visible sections'


def exercise(page):
    page.goto(base + '?mode=home')
    page.wait_for_function("document.querySelector('#example-method').textContent.includes('NASA')")
    page.evaluate('document.fonts.ready')
    assert page.locator('.hero + #monitor + #quiz').count() == 1
    assert page.locator('#break-even').is_hidden()
    assert page.locator('#lead').is_hidden()
    page.locator('.size-options button').last.click()
    meter = page.locator('#usage-example')
    meter.press('Home')
    meter.press('ArrowRight')
    meter.press('ArrowRight')
    assert number(page, '#bill-before') == 700
    assert number(page, '#saved-year') == 5880
    assert number(page, '#array-cost') == 900000
    assert '630000' in ''.join(page.inner_text('#economy-tip').split())
    check_bounds(page)
    page.locator('#smaller').click()
    assert number(page, '#array-cost') == 270000
    assert number(page, '#saved-year') == 5806  # Winter output limits the smallest installation.
    assert page.locator('#smaller').is_hidden()
    page.locator('.size-options button').nth(1).click()
    assert number(page, '#saved-year') == 5880
    assert number(page, '#array-cost') == 450000
    for unit in ('kwh', 'bill'):
        page.locator(f'[data-units={unit}]').click()
        assert number(page, '#bill-before') == 700
        assert parse_qs(urlsplit(page.locator('#example-link').get_attribute('href')).fragment)['bill'] == ['700']
    end = urlsplit(page.locator('#end-estimate').get_attribute('href'))
    assert end.path.endswith('/raschet.html') and parse_qs(end.fragment)['bill'] == ['700']
    assert page.locator('.doc-link').get_attribute('href') == './checklist.pdf'
    for i, name in enumerate(('canopy', 'garage', 'ground')):
        page.locator('.macro-study button').nth(i).click()
        page.wait_for_function("document.querySelector('#macro img').naturalWidth > 0")
        assert page.locator('#macro img').get_attribute('src').endswith(name + '.svg')
        page.keyboard.press('Escape')

    page.locator('.other-mode').click()
    assert page.locator('.hero + #savings').count() == 1
    assert page.locator('#break-even').is_visible()
    assert page.locator('#system').is_hidden() and page.locator('#enterprise').is_visible()
    assert number(page, '#saved-year') == number(page, '#output-kwh') == 386340
    for i, (solar, grid) in enumerate([(35, 0), (12, 23), (0, 35)]):
        page.locator('[data-sun]').nth(i).click()
        assert number(page, '#solar-source') == solar
        assert number(page, '#grid-source') == grid
        assert page.locator('.shop-split i').evaluate('''(e,s) => e.offsetHeight > 0 &&
          Math.abs(e.offsetWidth - s*e.parentElement.offsetWidth/35) <= 1''', solar)
    page.locator('.capital summary').click()
    assert number(page, '#principal') == 2500000
    page.fill('#interest', '7.5')
    assert number(page, '#gross-interest') == 187500
    assert number(page, '#gross-saving') == number(page, '#saved-year')
    page.locator('.size-options button').first.click()
    assert number(page, '#gross-interest') == 112500
    assert number(page, '#gross-saving') == number(page, '#saved-year') == number(page, '#output-kwh')
    assert number(page, '#principal') == number(page, '#array-cost')
    page.locator('[data-sun]').first.click()
    assert number(page, '#solar-source') == 24 and number(page, '#grid-source') == 11
    page.fill('#interest', '-1')
    assert '₽' not in page.inner_text('#gross-interest')
    page.fill('#interest', '')
    assert 'Укажите' in page.inner_text('#gross-interest')
    check_bounds(page)
    page.locator('.other-mode').click()
    assert number(page, '#bill-before') == 700
    assert page.locator('.hero + #monitor + #quiz').count() == 1
    assert page.locator('#enterprise').is_hidden()
    check_bounds(page)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--disable-webgl'])
    for width in (320, 390, 768, 1366):
        page = browser.new_page(viewport=dict(width=width, height=844), reduced_motion='reduce')
        page.set_default_timeout(10000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('response', lambda r: errors.append(r.url) if r.url.startswith(base) and r.status >= 400 else None)
        page.route('https://**', lambda r: r.abort())
        exercise(page)
        page.close()
        print(width, 'OK')
    browser.close()
assert not errors, errors
