"""Run numerical tests and the browser suite against a freshly unpacked ZIP."""
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]


def run(*args, **kwargs):
    subprocess.run(args, cwd=ROOT, check=True, **kwargs)


if __name__ == '__main__':
    run('git', 'diff', '--check', 'HEAD')
    run('node', '--test', *sorted((ROOT / 'tests').glob('*.mjs')))
    run(sys.executable, 'tools/package_site.py')
    with TemporaryDirectory() as destination:
        with ZipFile(ROOT.parent / 'zelenyi-tarif-reg-ru.zip') as archive:
            if any(name.startswith(('design/', 'research/', '.github/', 'tests/'))
                   for name in archive.namelist()):
                raise ValueError('Unexpected development files in hosting archive')
            archive.extractall(destination)
        run(sys.executable, 'tests/calculator_browser.py',
            env={**os.environ, 'SITE_ROOT': destination})
