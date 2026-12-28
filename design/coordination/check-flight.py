"""Run with Playwright for Python and system Chromium against a local site.

python3 design/coordination/check-flight.py http://127.0.0.1:3039/
"""
import shutil
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3039/'
errors = []
vector = "--vector" in sys.argv


def click(page, selector):
    page.locator(selector).first.evaluate('el => el.click()')


def move(page, fraction):
    # Inspect settled states separately from the rapid-scroll checks.
    return page.evaluate("""async fraction => {
      const q = s=>document.querySelector(s);
      const scene = q('.delta-sticky');
      const start = scrollY + q('#equipment').getBoundingClientRect().top - parseFloat(getComputedStyle(scene).top);
      const source = q('.house-array .pv-module:nth-last-child(3)').getBoundingClientRect();
      const lift = scrollY + source.top + source.height/2 - innerHeight*.38;
      scrollTo({top:lift+(start-lift)*fraction,behavior:'instant'});
      for(let i=0; i<5; i++) await new Promise(requestAnimationFrame);
      const bounds = node => {
        const b = node.getBoundingClientRect();
        return [b.x+b.width/2,b.y+b.height/2];
      };
      const canvas = q('.delta-model');
      return {
        canvas:bounds(canvas), slot:bounds(q('.delta-canvas')),
        from:bounds(q('.lift-source')), glow:Number(q('.lift-source').style.getPropertyValue('--lift-glow')),
        opacity: Number(canvas.style.opacity), width:document.body.scrollWidth
      };
    }""", fraction)


def aligned(sample, key, tolerance=1):
    for a, b in zip(sample['canvas'], sample[key]):
        assert abs(a-b) < tolerance, sample


def fast_scroll(page):
    # Sample the first painted frame, including a reversal just as the glass
    # reaches its slot. Waiting for the scene to settle hides one-frame lag.
    samples = page.evaluate("""async () => {
      const q = s => document.querySelector(s);
      const rect = s => q(s).getBoundingClientRect();
      const stage = rect('.delta-sticky');
      const top = parseFloat(getComputedStyle(q('.delta-sticky')).top);
      const from = rect('.delta').top + scrollY - top;
      const exit = from + rect('.delta').height - stage.height;
      const slot = '#array-plan i:last-child';
      const finish = rect(slot).top + scrollY + rect(slot).height/2 - innerHeight*.33;
      const dock = exit + (finish - exit)*.93;
      const samples = [];
      for (const [y, target] of [[from+10,'.delta-canvas'], [dock,slot], [finish+3,slot],
                                 [dock,slot], [from+10,'.delta-canvas'], [rect('.lift-source').top+scrollY-innerHeight*.44,'.lift-source']]) {
        scrollTo({top:y,behavior:'instant'});
        await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve,0)));
        const t = rect(target), c = rect('.delta-model');
        const panel = q('.delta-model .pv-stack');
        samples.push({target, canvas:[c.x+c.width/2,c.y+c.height/2], expected:[t.x+t.width/2,t.y+t.height/2],
          heightError: panel && y === dock ? Math.abs(panel.getBoundingClientRect().height-t.height) : 0,
          opacity: Number(q('.delta-model').style.opacity)});
      }
      return samples;
    }""")
    for sample in samples:
        aligned(sample, 'expected', 1)
        assert sample['heightError'] < 1, sample
    assert [s['opacity'] for s in samples] == [1, 1, 0, 1, 1, 0], samples


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),
                                 args=['--disable-webgl' if vector else '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=390, height=844))
    page.set_default_timeout(20000)
    page.route('https://**', lambda route: route.abort())
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    page.evaluate('document.fonts.ready')
    click(page, '[data-light=day]')
    page.locator('#roof-study').evaluate("e=>e.scrollIntoView({behavior:'instant'})")
    page.wait_for_selector('.lift-source', state='attached')
    for w, h in [(390,844), (767,1024), (768,1024), (1280,600), (1366,768), (390,844)]:
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_function("document.querySelector('.delta').classList.contains('scroll-show')")
        start = move(page, 0)
        assert start['width'] == w and start['opacity'] == 0, start
        aligned(start, 'from')
        assert move(page,.10)['glow'] > .95
        up = move(page, .43)
        aligned(move(page, 1), 'slot')
        down = move(page, .43)
        for a,b in zip(up['canvas'],down['canvas']):
            assert abs(a-b)<1, (up,down)
        aligned(move(page, 0), 'from')
        click(page,'.roof-view button:nth-child(2)')
        assert page.locator('.before-after').get_attribute('data-mode') != 'plan'
        bare = move(page, .43)
        assert bare['glow'] == 0
        aligned(bare, 'slot')
        click(page,'.roof-view button:first-child')
        click(page,'header [data-mode-set=business]')
        page.wait_for_selector('.delta-model',state='hidden')
        assert page.locator('#equipment').is_hidden()
        click(page,'header [data-mode-set=home]')
        page.wait_for_function("document.querySelector('.delta').classList.contains('scroll-show')")
        move(page, 0)
        if vector:
            assert page.locator('.delta-model[data-vector] .pv-stack svg').count() == 5
        else:
            assert page.locator('canvas').count() == 1
        print(w, 'roof, return, bare, business OK')
    # Changing between home and business rebuilds the slots with a staggered entrance.
    page.evaluate("Promise.all(document.querySelector('#array-plan').getAnimations({subtree:true}).map(a=>a.finished))")
    # At the end of the tour, the centre of the model reaches the final slot.
    # Scroll to the same point in both directions. No animation clock is needed.
    for w,h in [(390,844), (768,1024), (1280,600), (1366,768)]:
        page.set_viewport_size(dict(width=w, height=h))
        move(page, 0)
        fast_scroll(page)
        finish = page.evaluate('''() => {
          const last = document.querySelector('#array-plan i:last-child').getBoundingClientRect();
          const head = parseFloat(getComputedStyle(document.querySelector('.delta-sticky')).top);
          const roof = document.querySelector('.lift-source').getBoundingClientRect();
          const lift = roof.top + roof.height/2 - innerHeight*.38;
          return (last.y+last.height/2-innerHeight*.33-lift) /
            (document.querySelector('#equipment').getBoundingClientRect().top-head-lift);
        }''')
        peak = move(page, finish+.003)
        assert peak['opacity']==0, peak
        target = page.locator('#array-plan i:last-child').bounding_box()
        aligned({**peak, 'target':[target['x']+target['width']/2, target['y']+target['height']/2]}, 'target')
        aligned(move(page,1), 'slot')
        aligned(move(page,0), 'from')
        page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        page.wait_for_function("getComputedStyle(document.querySelector('.delta-model')).opacity==='0'")
        print(w, 'array landing and return OK')
    # Simulate the height reserved for an iOS home indicator under the chat bar.
    page.set_viewport_size(dict(width=390, height=844))
    page.add_style_tag(content='html{--dock:98px}')
    page.evaluate("window.dispatchEvent(new Event('resize'))")
    aligned(move(page,1), 'slot')
    assert page.evaluate('''() => document.querySelector('.delta-sticky').getBoundingClientRect().bottom
                          <= document.querySelector('#chat-fab').getBoundingClientRect().top + 1''')
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function("!document.querySelector('.delta').classList.contains('scroll-show')")
    page.locator('#equipment').evaluate("e=>e.scrollIntoView({behavior:'instant'})")
    click(page,'.delta-controls button:nth-child(2)')
    page.wait_for_selector('.delta[data-view="1"]')
    if not vector:
        page.evaluate("""document.querySelector('canvas.delta-model').getContext('webgl2')
                         .getExtension('WEBGL_lose_context').loseContext()""")
        page.wait_for_selector('canvas.delta-model', state='detached')
    for view in (1,2,0):
        click(page, f'.delta-controls button:nth-child({view+1})')
        page.wait_for_function("""n => {
          const img = document.querySelector('.delta-still');
          return img.src.endsWith('delta-'+n+'.webp') && img.naturalWidth>0;
        }""", arg=view)
        assert page.locator('.delta-still').is_visible()
    page.emulate_media(reduced_motion='no-preference')
    page.wait_for_selector('.delta-model[data-vector] .pv-stack')
    print('Reduced motion, three stills and vector rendering OK')
    assert not errors, errors
    browser.close()
