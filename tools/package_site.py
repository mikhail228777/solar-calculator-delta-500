"""Build the static hosting ZIP from the site root, leaving design sources out."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
output = root.parent / 'zelenyi-tarif-reg-ru.zip'
pages = """
index.html raschet.html home.html industry.html methodology.html
checklist.pdf methodology.pdf LICENSE-Leaflet.txt
upgrade.css cover.css fit.css light.css film.css serious.css room.css popups.css fx.css hero-model.css estate.css type.css roof-study.css journey.css cinema.css delta.css sunlight.css
motion.css landing.css editorial.css roof.css raschet-theme.css leaflet.css style.css
pv-array.js hero-array.js hero-scroll.js roof-study.js journey.js house-profile.js scenarios.js cinema.js
film.js room.js fx.js ab.js popups.js place-map.js station.js landing.js scenery.js panel3d.js prices.js roof.js energy-balance.js forecast.js forecast-view.js solar.js
geometry.js providers.js map-view.js map-yandex.js map-leaflet.js config.js
raschet-motion.js leaflet.js app.js calculator-template.js
""".split()
unused = {
    'home-wide.webp', 'home-tall.webp', 'panel.glb', 'delta-module.png',
    'founder.webp', 'roof-detail-1.webp', 'roof-detail-2.webp', 'glass.webp', 'cells.webp',
    'install.webp', 'install.mp4', 'reserve.mp4', 'home.mp4', 'biz.mp4', 'module.js', 'module.webp',
    'willow.webp', 'villa-day.webp', 'villa-night.webp', 'detail-edge.webp', 'inverters.webp', 'biz-day.webp', 'solar-night.webp', 'solar-day.webp', 'estate-day.webp', 'estate-night.webp',
    'canopy.svg', 'garage.svg', 'ground.svg'
}
files = [root / name for name in pages]
for folder in ('media', 'vendor', 'images', 'data'):
    files.extend(sorted(
        f for f in (root / folder).rglob('*')
        if f.is_file() and not f.is_symlink() and f.name not in unused
        and not any(part.startswith('.') for part in f.relative_to(root).parts)
        and (f.suffix != '.mp4' or f.parent.name in ('films', 'objects'))
    ))
with ZipFile(output, 'w') as archive:
    for source in files:
        entry = ZipInfo(source.relative_to(root).as_posix())
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, source.read_bytes(), compress_type=ZIP_DEFLATED)
with ZipFile(output) as archive:
    bad = archive.testzip()
    if bad:
        raise ValueError(f'Corrupt archive member: {bad}')
print(f'{output} ({len(files)} files)')
