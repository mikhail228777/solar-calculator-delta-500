"""Run with python3 tests/calculator_browser.py (Python Playwright + Chromium).
Set SITE_ROOT to test the extracted hosting archive. No external traffic or HTTP logs.
"""
import json
import os
import re
import shutil
import threading
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Calculator(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = os.getenv('SITE_ROOT', Path(__file__).resolve().parents[1])
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=root))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f'http://127.0.0.1:{cls.server.server_port}/'
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path=shutil.which('chromium'))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.errors = []
        self.page = self.new_page()

    def new_page(self, width=390):
        page = self.browser.new_page(viewport={'width': width, 'height': 844},
                                     reduced_motion='reduce', service_workers='block')
        self.addCleanup(page.close)
        page.set_default_timeout(7000)
        page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(
            (self.base, 'blob:', 'data:')) else r.abort())
        page.on('pageerror', lambda e: self.errors.append(e.name))
        page.on('response', lambda r: self.errors.append(r.status)
                if r.url.startswith(self.base) and r.status >= 400 else None)
        return page

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def dimensions(self, page):
        page.locator('[name=roof-input][value=dims]').evaluate('el => el.click()')
        page.fill('#len-a', '12')
        page.fill('#len-b', '7')
        page.press('#len-b', 'Tab')

    def request_text(self, page):
        with page.expect_download() as download:
            page.click('#lead-button')
        return download.value.path().read_text(encoding='utf-8-sig')

    def test_map_first_and_address_handoff(self):
        p = self.page
        requests = []
        p.on('request', lambda request: requests.append(request.url))
        p.goto(self.base + '?mode=business')
        p.fill('#hero-form input', 'synthetic-street-123')
        p.click('#hero-form button')
        p.wait_for_selector('#map.leaflet-container')
        self.assertIn('здание', p.inner_text('#h-place'))
        self.assertIn('предприятия', p.inner_text('#calc-purpose'))
        self.assertEqual(p.input_value('#address'), 'synthetic-street-123')
        self.assertIsNone(p.evaluate("sessionStorage.getItem('zt-address')"))
        self.assertFalse(any('photon.' in url or 'synthetic-street' in url for url in requests))
        self.assertNotIn('pickup', p.url)
        p.get_by_text('Снимки не загрузились.', exact=False).last.wait_for()
        p.click('[name=roof-input][value=dims]+span')
        self.assertTrue(p.is_visible('#len-a'))
        self.assertFalse(p.is_visible('#map'))

    def test_pinch_zoom_and_roof(self):
        for width, height in [(390, 844), (1366, 768)]:
            p = self.new_page(width)
            p.set_viewport_size(dict(width=width, height=height))
            # Serve synthetic image tiles only. Leaflet handles all gestures and geometry.
            p.route('https://server.arcgisonline.com/**', lambda route: route.fulfill(
                content_type='image/svg+xml',
                body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
            p.goto(self.base + 'raschet.html')
            p.wait_for_selector('#map.leaflet-container')
            p.wait_for_selector('#map-loading', state='hidden')
            box = p.locator('#map').bounding_box()
            self.assertLess(box['y'], height * .55)
            x, y = [round(box[pos] + box[dim] / 2) for pos, dim in [('x', 'width'), ('y', 'height')]]
            if width == 390:
                client = p.context.new_cdp_session(p)
                client.send('Emulation.setTouchEmulationEnabled', dict(enabled=True, maxTouchPoints=2))
                for radius in range(20, 92, 6):
                    client.send('Input.dispatchTouchEvent', dict(
                        type='touchStart' if radius == 20 else 'touchMove',
                        touchPoints=[dict(x=x+d, y=y, id=i) for i, d in enumerate((-radius, radius))]))
                    p.wait_for_timeout(24)
                client.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
                p.wait_for_selector('.leaflet-tile-loaded[src*="/tile/14/"]')
                self.assertEqual(p.evaluate('window.visualViewport.scale'), 1)
            else:
                p.mouse.click(x, y)
                p.wait_for_selector('.leaflet-tile-loaded[src*="/tile/16/"]')
            p.wait_for_function("!document.querySelector('.leaflet-zoom-anim,.leaflet-touching')")
            p.mouse.click(x, y)
            p.locator('#draw-hint').filter(has_text='1 из 3').wait_for()
            p.wait_for_function("!document.querySelector('.leaflet-zoom-anim,.leaflet-touching')")
            for dx, dy in [(-40, 30), (40, 30), (40, -20)]:
                p.mouse.click(x + dx, y + dy)
            p.wait_for_selector('#roof-summary')
            self.assertIn('м²', p.inner_text('#area-out'))
            self.assertTrue(p.is_visible('#fit-out'))
            self.assertIn(p.inner_text('#true-area-out'), p.inner_text('#draw-hint'))
            self.assertIn('кВт', p.inner_text('#draw-hint'))
            p.click('#undo')
            self.assertTrue(p.is_hidden('#roof-summary'))
            self.assertIn('3 из 3', p.inner_text('#draw-hint'))
            p.click('#restart')
            self.assertIn('1 из 3', p.inner_text('#draw-hint'))

    def test_only_active_consumption_is_used(self):
        p = self.page
        p.goto(self.base + 'raschet.html#mode=home&input=dims&kwh=300')
        self.dimensions(p)
        p.click('#calculate')
        p.wait_for_selector('#result')
        p.click('[name=unit-home][value=bill]+span')
        self.assertTrue(p.is_hidden('#result'))
        self.assertNotIn('kwh=', p.url)
        p.fill('#bill', '4200')
        p.click('#calculate')
        p.wait_for_selector('#result')
        self.assertIn('bill=4200', p.url)
        self.assertNotIn('kwh=', p.url)
        p.reload()
        p.wait_for_selector('#result')
        self.assertTrue(p.is_visible('#bill'))
        p.fill('#len-a', '501')
        p.press('#len-a', 'Tab')
        self.assertTrue(p.is_hidden('#result'))
        self.assertNotIn('r=', p.url)
        p.click('#calculate')
        self.assertIn('500', p.inner_text('#roof-error'))

    def test_share_choices(self):
        p = self.page
        remote_searches = []
        p.on('request', lambda r: remote_searches.append(True) if 'photon.komoot.io' in r.url else None)
        p.add_init_script("""window.sent = [];
          Object.defineProperty(navigator, 'share', {value: async data => sent.push(data.url)});""")
        p.goto(self.base + 'raschet.html?q=synthetic-place#kwh=300&mode=home&billb=40000&unknown=private')
        p.wait_for_function('document.querySelector("#address").value.length > 0')
        self.dimensions(p)
        p.click('#calculate')
        p.click('#variants summary')
        p.wait_for_function("location.hash.includes('alt=')")
        p.click('#share')
        p.wait_for_selector('#share-dialog[open]')
        p.keyboard.press('Escape')
        p.click('#share')
        p.click('#share-cancel')
        self.assertEqual(p.evaluate('sent.length'), 0)
        for option in ('private', 'full'):
            p.click('#share')
            p.click('#share-' + option)
            url = urlsplit(p.evaluate('sent.at(-1)'))
            self.assertFalse(url.query)
            params = parse_qs(url.fragment)
            self.assertNotIn('unknown', params)
            self.assertNotIn('billb', params)
            self.assertEqual(params['kwh'], ['300'])
            self.assertEqual('r' in params, option == 'full')
            self.assertEqual('alt' in params, option == 'full')
        self.assertFalse(remote_searches)
        self.assertFalse(urlsplit(p.url).query)

    def test_clipboard_and_manual_copy(self):
        p = self.page
        p.context.grant_permissions(['clipboard-read', 'clipboard-write'], origin=self.base[:-1])
        p.goto(self.base + 'raschet.html#mode=home&kwh=300&input=dims')
        self.dimensions(p)
        p.click('#calculate')
        p.click('#share')
        p.click('#share-private')
        p.wait_for_selector('#share-dialog', state='hidden')
        private = p.evaluate('navigator.clipboard.readText()')
        self.assertNotIn('r', parse_qs(urlsplit(private).fragment))
        p.evaluate("Object.defineProperty(navigator,'clipboard',{value:null})")
        p.click('#share')
        p.click('#share-private')
        self.assertEqual(p.input_value('#share-manual input'), private)
        p.click('#share-full')
        self.assertIn('r', parse_qs(urlsplit(p.input_value('#share-manual input')).fragment))

    def test_pdf_and_print(self):
        for mode, width in [('home', 320), ('business', 1366)]:
            p = self.new_page(width)
            p.goto(self.base + 'raschet.html#mode=' + mode +
                   '&billb=40000&kwh=300&input=dims&growth=4&reserve=75000')
            self.dimensions(p)
            p.fill('#address', 'А' * 160)
            p.click('#calculate')
            count = 2
            if mode == 'business':
                p.select_option('#shift', 'night')
                p.wait_for_function("location.hash.includes('shift=night')")
                p.click('#variants summary')
                p.wait_for_selector('#compare-rows td')
                count += 2
                p.wait_for_selector('#forecast-rows td')
            p.wait_for_selector('#pdf')
            p.evaluate('document.fonts.ready')
            metrics = [p.inner_text(selector) for selector in ['.saving-sub'] + (
                       ['#forecast-method', '#forecast-break', '#forecast-totals b'] if mode == 'business' else [])]
            p.emulate_media(media='print')
            p.evaluate("window.dispatchEvent(new Event('beforeprint'))")
            report = p.locator('.print-report')
            self.assertEqual(report.locator('.pdf-page').count(), count)
            self.assertTrue(report.evaluate("""sheet => [...sheet.children].every(page => {
                const foot = page.lastElementChild;
                return foot.getBoundingClientRect().top > foot.previousElementSibling.getBoundingClientRect().bottom
                  && page.scrollWidth <= page.clientWidth + 1;
            })"""))
            text = ''.join(report.inner_text().split())
            self.assertTrue(all(''.join(metric.split()) in text for metric in metrics))
            self.assertTrue('А' * 160 in text)
            p.evaluate("window.dispatchEvent(new Event('afterprint'))")
            printed = p.pdf(prefer_css_page_size=True, print_background=True)
            p.emulate_media(media='screen')
            with p.expect_download(timeout=25000) as ev:
                p.click('#pdf')
            exported = ev.value.path().read_bytes()
            for data in [printed, exported]:
                self.assertTrue(data.startswith(b'%PDF'))
                self.assertEqual(len(re.findall(rb'/Type\s*/Page\b', data)), count)
            p.close()

    def test_manual_without_maps(self):
        p = self.page
        urls = []
        p.on('request', lambda r: urls.append(urlsplit(r.url).path))
        p.goto(self.base + 'raschet.html#mode=home&input=dims&kwh=300')
        self.dimensions(p)
        p.click('#calculate')
        p.wait_for_selector('#pdf')
        p.reload()
        p.wait_for_selector('#pdf')
        self.assertNotIn('/map-view.js', urls)
        self.assertNotIn('/leaflet.js', urls)
        self.assertNotIn('/vendor/html2pdf.bundle.min.js', urls)
        p.click('#show-map')
        p.wait_for_selector('#map.leaflet-container')
        self.assertEqual(p.locator('html').get_attribute('data-map'), 'esri')
        self.assertEqual(urls.count('/map-view.js'), 1)

    def test_viewports_and_keyboard(self):
        for width, mode in [(320, 'home'), (390, 'business'), (768, 'home'), (1366, 'business')]:
            with self.subTest(width=width):
                p = self.new_page(width)
                p.goto(self.base + 'raschet.html#mode=' + mode + '&input=dims&kwh=300&billb=40000')
                p.wait_for_selector('#len-a')
                p.fill('#len-a', '12')
                p.fill('#len-b', '7')
                p.press('#len-b', 'Tab')
                for roof, count in [('gable', '30'), ('hip', '10'), ('flat', '18')]:
                    p.press(f'[name=roof][value={roof}]', 'Space')
                    self.assertEqual(p.inner_text('#fit-out b').split()[0], count)
                p.press('#calculate', 'Enter')
                p.wait_for_selector('#pdf')
                self.assertEqual(p.is_visible('#forecast'), mode == 'business')
                p.press('#variants summary', 'Enter')
                p.wait_for_selector('#compare-rows td')
                if mode == 'business':
                    p.press('#forecast-settings summary', 'Enter')
                    p.press('#forecast-year', 'ArrowRight')
                    self.assertEqual(p.inner_text('#forecast-index'), '11')
                p.press('#share', 'Enter')
                p.wait_for_selector('#share-dialog[open]')
                self.assertTrue(p.evaluate('document.activeElement.id === "share-cancel"'))
                p.keyboard.press('Escape')
                self.assertTrue(p.evaluate('document.activeElement.id === "share"'))
                self.assertTrue(p.evaluate('document.documentElement.scrollWidth <= innerWidth'))
                self.assertTrue(p.evaluate('''[...document.querySelectorAll(
                    '#forecast, #shift-card, #variants, .quote-table, #result-hero'
                )].every(el => el.scrollWidth <= el.clientWidth + 1)'''))
                p.close()

    def test_zero_share_and_metadata(self):
        p = self.page
        p.goto(self.base + 'raschet.html#mode=home&kwh=300&input=dims')
        self.assertIn('noindex', p.locator('meta[name=robots]').get_attribute('content'))
        self.assertEqual(p.locator('meta[name=referrer]').get_attribute('content'), 'strict-origin')
        schema = json.loads(p.locator('script[type="application/ld+json"]').text_content())
        self.assertEqual(schema['@type'], 'WebApplication')
        self.dimensions(p)
        p.click('#calculate')
        p.click('#result .assume summary')
        p.fill('#a-self', '0')
        p.press('#a-self', 'Tab')
        p.wait_for_function("location.hash.includes('self=0')")
        p.reload()
        p.wait_for_selector('#pdf')
        self.assertEqual(p.input_value('#a-self'), '0')
        self.assertEqual(p.inner_text('.saving-sub').split()[1], '0')
        self.assertNotIn('купа', p.inner_text('#result'))

    def test_power_from_landing(self):
        p = self.page
        p.goto(self.base + 'raschet.html#mode=home&bill=3500&kw=3&input=dims')
        self.dimensions(p)
        p.click('#calculate')
        p.wait_for_selector('.station')
        self.assertIn('3 кВт', p.inner_text('.station').replace('\xa0', ' '))

    def test_forecast(self):
        p = self.page
        p.goto(self.base + 'raschet.html#mode=business&billb=40000&input=dims')
        self.dimensions(p)
        p.click('#calculate')
        p.click('#forecast-settings summary')
        self.assertIn('Нужна смета', p.inner_text('#forecast-totals'))
        for key, value in [('wear', '0'), ('growth', '2'), ('reserve', '73000'), ('service', '1200')]:
            p.fill(f'#forecast-fields [name={key}]', value)
        p.press('#forecast-year', 'End')
        self.assertEqual(p.inner_text('#forecast-index'), '25')
        rows = p.locator('#forecast-rows tr').all_inner_texts()
        self.assertEqual(len(rows), 4)
        for row in rows:
            _, net, backup = row.split('\t')
            amount = lambda s: int(''.join(s.replace('₽', '').split()))
            self.assertEqual(amount(net) - amount(backup), 73000)
        p.fill('#forecast-fields [name=wear]', '150')
        self.assertTrue(p.is_visible('#forecast-status'))
        p.reload()
        p.wait_for_selector('#forecast-rows td')
        self.assertEqual(p.locator('#forecast-rows tr').all_inner_texts(), rows)
        self.assertEqual(p.input_value('#forecast-year'), '25')
        self.assertEqual(p.input_value('[name=wear]'), '0')

    def test_shifts(self):
        p = self.page
        p.goto(self.base + 'raschet.html#mode=business&billb=40000&input=dims')
        self.dimensions(p)
        p.click('#calculate')
        p.wait_for_selector('#shift')
        self.assertEqual(p.input_value('#shift'), '')
        self.assertEqual(p.locator('.shift-row').count(), 4)
        savings = []
        for shift in ['day', 'round', 'night']:
            p.select_option('#shift', shift)
            p.wait_for_function("key => location.hash.includes('shift=' + key)", arg=shift)
            savings.append(int(''.join(c for c in p.inner_text('.saving-sub') if c.isdigit())))
        self.assertGreater(savings[0], savings[1])
        self.assertGreater(savings[1], savings[2])
        p.reload()
        p.wait_for_selector('#shift')
        self.assertEqual(p.input_value('#shift'), 'night')
        self.assertIn('22–06', self.request_text(p))

    def test_survey_round_trip(self):
        p = self.page
        p.goto(self.base + '?mode=business')
        # The mode of the page answers the first question. Back still lets the visitor change it.
        self.assertTrue(p.is_visible('.quiz-step[data-step="2"]'))
        p.click('#quiz-back')
        for value in ['business', '40000', 'round']:
            p.click(f'#quiz-card [data-value="{value}"]')
        p.fill('#quiz-form input', 'Ростов-на-Дону')
        p.click('#quiz-form button')
        p.wait_for_function('document.querySelector("#address")?.value.length > 0')
        self.dimensions(p)
        p.click('.module-settings summary')
        for field, value in [('watts', '450'), ('length', '1900'), ('width', '1100')]:
            p.fill('#module-' + field, value)
        p.click('#module-form [type=submit]')
        p.click('#calculate')
        p.click('#variants summary')
        p.wait_for_function("location.hash.includes('alt=')")
        rows = p.inner_text('#compare-rows')
        saved = p.url
        self.assertIn('круглосуточно', self.request_text(p))
        p.reload()
        self.assertIn('круглосуточно', self.request_text(p))
        other = self.new_page(1366)
        other.goto(saved)
        self.assertIn('круглосуточно', self.request_text(other))
        self.assertEqual(other.inner_text('#compare-rows'), rows)
        self.assertIn('450 Вт · 1900 × 1100 мм', other.text_content('#module-description'))

    def test_legacy_and_home(self):
        p = self.page
        p.goto(self.base + 'raschet.html#mode=home&context=often&kwh=300&input=dims')
        self.dimensions(p)
        p.click('#calculate')
        p.wait_for_selector('#pdf')
        p.reload()
        self.assertIn('отключают часто', self.request_text(p))
        parts = urlsplit(p.url)
        params = parse_qs(parts.fragment)
        params.pop('context', None)
        params['roof'] = ['pitched']
        for context in [None, 'round', 'invalid']:
            if context:
                params['context'] = [context]
            p.goto('about:blank')
            p.goto(parts._replace(fragment=urlencode(params, doseq=True)).geturl())
            result = self.request_text(p)
            self.assertNotIn('круглосуточно', result)
            self.assertNotIn('отключают часто', result)
            self.assertNotIn('context=', urlsplit(p.url).fragment)
            self.assertEqual(p.input_value('#kwh-home'), '300')


if __name__ == '__main__':
    unittest.main(verbosity=2)
