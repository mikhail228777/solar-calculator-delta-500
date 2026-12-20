"""Full landing-to-PDF journeys. Run against a static HTTP server, with Playwright and Chromium."""
from pathlib import Path
import shutil
import sys
import tempfile
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3084/'
out = Path(sys.argv[2]) if len(sys.argv)>2 else Path(tempfile.mkdtemp())
out.mkdir(parents=True,exist_ok=True)
errors = []


def center(node):
    node.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")


def check_hero(page, mode):
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    assert page.locator('body').get_attribute('data-mode') == mode
    assert page.evaluate("""() => {
        const rect = key => document.querySelector(key).getBoundingClientRect();
        const point = rect('.point-label'), label = rect('.scene-tag'), dock = rect('#chat-fab');
        return (point.right <= label.left || point.left >= label.right || point.bottom <= label.top || point.top >= label.bottom)
          && (!dock.height || rect('.hero-why').bottom <= dock.top + 1);
    }"""), (page.viewport_size, mode)
    if mode=='business':
        assert page.evaluate("""() => ['.chart-card','.rate-cta','.chart-card .bar-col:last-child'].every(
          s => document.querySelector(s).getBoundingClientRect().right <= innerWidth)""")


def compact(page):
    page.goto(url)
    page.evaluate('document.fonts.ready')
    for w,h in [(320,568),(320,620),(360,640),(375,667),(390,844),(430,730),(540,720),(767,700),(768,768),(820,1180),(1024,690),(1100,768)]:
        page.set_viewport_size(dict(width=w,height=h))
        for mode in ('business','home'):
            page.locator(f'[data-mode-set="{mode}"]').click()
            page.wait_for_timeout(120)
            check_hero(page,mode)
            if (w,h) in [(320,568),(1024,690)]:
                page.screenshot(path=out/f'{mode}-{w}.jpg',quality=90)
    page.set_viewport_size(dict(width=390,height=844))
    page.locator('.burger').click()
    page.locator('#menu [data-contact=max]').click()
    page.keyboard.press('Escape')
    assert page.locator('#menu').is_visible() and not page.locator('#chat-notice').is_visible()
    page.locator('#menu .btn').focus()
    for _ in range(3):
        page.keyboard.press('Tab')
        assert page.evaluate('document.activeElement===document.body || !!document.activeElement.closest("#menu")')
    page.keyboard.press('Escape')
    assert page.locator('.burger').evaluate('el=>el===document.activeElement')
    page.locator('.burger').click()
    page.set_viewport_size(dict(width=1366,height=800))
    page.locator('#menu').wait_for(state='hidden')
    page.locator('[data-mode-set=home]').press('ArrowRight')
    assert page.locator('body').get_attribute('data-mode')=='business'
    page.locator('[data-mode-set=business]').press('ArrowLeft')
    # A mode change or Back during an animated quiz transition cancels the old step.
    page.emulate_media(reduced_motion='no-preference')
    page.reload()
    page.evaluate("""() => {
      document.querySelector('[data-name=segment][data-value=home]').click();
      document.querySelector('[data-mode-set=business]').click();
    }""")
    page.wait_for_timeout(300)
    assert page.locator('.quiz-step[data-step="1"]').is_visible()
    page.locator('[data-name=segment][data-value=business]').click()
    page.locator('#usage-options').wait_for()
    page.evaluate("""() => {
      document.querySelector('#usage-options button').click();
      document.querySelector('#quiz-back').click();
    }""")
    page.wait_for_timeout(300)
    assert page.locator('.quiz-step[data-step="1"]').is_visible()
    print('Compact layouts, keyboard, menu, quiz interruption OK')


def journey(page,mode):
    home = mode=='home'
    page.goto(url+'?mode='+mode)
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(350)
    check_hero(page,mode)
    page.screenshot(path=out/f"{mode}-{page.viewport_size['width']}.jpg",quality=90)
    for channel,name in [('whatsapp','WhatsApp'),('max','MAX'),('telegram','Telegram')]:
        region = '#chat-fab' if page.viewport_size['width'] < 1100 else '#header'
        link = page.locator(f'{region} [data-contact="{channel}"]')
        link.click()
        assert page.locator('#chat-notice').is_visible()
        assert page.locator('#chat-title').inner_text() == name
        assert 'mode='+mode in page.locator('#chat-notice a').get_attribute('href')
        page.keyboard.press('Escape')
        assert link.evaluate('el=>el===document.activeElement')
    if home:
        page.locator('[data-light=night]').click()
        assert page.locator('body.night-view').count()
        page.locator('.compare-roof').click()
        assert not page.locator('.roof-point').is_visible()
        page.locator('.compare-roof').click()
        page.locator('[data-light=day]').click()
    page.locator('#hero-form button').click()
    page.wait_for_url('**/raschet.html#**')
    assert page.locator('[name=roof-input][value=map]').is_checked()
    assert 'mode='+mode in page.url
    page.goto(url+'?mode='+mode)
    center(page.locator('#quiz-card'))
    page.locator(f'[data-name=segment][data-value={mode}]').click()
    page.locator('#usage-options button').nth(1).click()
    page.locator('#step3-options').wait_for()
    page.locator('#quiz-back').click()
    page.locator('#usage-options button').nth(1).click()
    page.locator('#step3-options button').nth(1).click()
    page.locator('#quiz-form button').click()
    page.wait_for_url('**/raschet.html#**')
    parsed = urlparse(page.url)
    params = parse_qs(parsed.fragment)
    assert not parsed.query and params['input']==['dims'] and params['mode']==[mode],page.url
    assert params['context']==(['sometimes'] if home else ['week']),page.url
    assert page.locator('[name=roof-input][value=dims]').is_checked()
    amount=page.locator('#kwh-home' if home else '#bill-b').input_value()
    assert ''.join(amount.split()) == ('300' if home else '40000'),amount
    print(mode,page.viewport_size,'form, contacts, quiz OK')
    for kind in ['gable','hip','flat']:
        page.locator(f'[name=roof][value={kind}]+span').click()
        page.locator('[name=roof-input][value=dims]+span').click()
        page.fill('#len-a','12')
        page.fill('#len-b','7')
        page.locator('#len-b').blur()
        page.wait_for_timeout(300)
        page.locator('#calculate').click()
        page.locator('#result').wait_for()
        assert not page.locator('#calc-error').is_visible()
        assert page.evaluate('document.body.scrollWidth <= innerWidth')
        assert 'NaN' not in page.locator('#result').inner_text()
        if kind=='gable':
            page.locator('#variants summary').click()
            page.locator('#compare-rows tr').first.wait_for()
            with page.expect_download(timeout=40000) as action:
                page.click('#pdf')
            dest=out/f"example-{mode}-{page.viewport_size['width']}.pdf"
            action.value.save_as(dest)
            data=dest.read_bytes()
            assert data.startswith(b'%PDF') and b'%%EOF' in data[-100:]
            print(dest.name, len(data))
            page.locator('#variants summary').click()
    print(mode,'12 x 7 m, three roof shapes OK')


with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--disable-webgl'])
    for width,height in [(390,844),(1366,800)]:
        page=br.new_page(viewport=dict(width=width,height=height),reduced_motion='reduce')
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('response',lambda r: errors.append((r.status,r.url)) if r.url.startswith(url) and r.status>=400 else None)
        page.route('https://**',lambda route:route.abort())
        for mode in ('home','business'):
            journey(page,mode)
        if width==1366:
            compact(page)
        page.close()
    br.close()
assert not errors,errors
