import base64
import json
from pathlib import Path
import subprocess
import urllib.request

repo = 'Mc5mr/EquicordPrivatee'
tag = 'equicord-v25-131'
notes = '''تصحيح مفتاح الإضافات 131

- إعادة مفتاح Equicord الأصلي لتشغيل الإضافات وإيقافها.
- إزالة سطر حالة التشغيل وزر إعادة تشغيل Discord من بطاقات الإضافات.
- حفظ التفعيل واستدعاء تشغيل الإضافة أو إيقافها من المفتاح المعتاد، مع استعادة الحالة عند فشل التشغيل.
- الحفاظ على تنبيه إعادة التشغيل المعتاد للإضافات التي تتطلبه.

التحقق: المفتاح الأصلي مع React الحقيقي في Chromium، بالماوس ولوحة المفاتيح، وبالعربية والإنجليزية وعند أحجام مختلفة. اختبارات دورة التشغيل، وفحص TypeScript، وبناء العميل والمثبت والتحقق من الحزمة المضمّنة وSHA256.

أغلق Discord بالكامل ثم استخدم Reinstall / Repair بالمثبت الجديد.
'''
Path('release-v131/notes.md').write_text(notes, encoding='utf-8')
assets = ['release-v131/Mc5mr-Equicord-Installer.exe', 'release-v131/Mc5mr-Equicord-Installer.exe.sha256', 'release-v131/desktop.asar', 'release-v131/desktop.sha256']
existing = subprocess.run(['gh', 'release', 'view', tag, '--repo', repo], capture_output=True)
if existing.returncode == 0:
    raise RuntimeError('Release 131 already exists. Verify it before changing a published release.')
subprocess.run(['gh', 'release', 'create', tag, *assets, '--repo', repo, '--target', 'codex/release-131', '--title', 'Mc5mr Equicord 131', '--notes-file', 'release-v131/notes.md', '--latest'], check=True)
release = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/releases/tags/' + tag]))
feed = json.loads(Path('release-v131/modern.json').read_text())
for asset in feed['assets']:
    remote = next(item for item in release['assets'] if item['name'] == asset['name'])
    if remote['size'] != asset['size'] or remote.get('digest') != 'sha256:' + asset['sha256']:
        raise RuntimeError('Uploaded asset checksum does not match the tested build')
    url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + asset['name']
    with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=120) as response:
        if response.status != 200:
            raise RuntimeError('Anonymous download verification failed')
current = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/contents/modern.json?ref=main']))
payload = {'message': 'Publish verified Mc5mr 131 update metadata', 'branch': 'main', 'sha': current['sha'], 'content': base64.b64encode(Path('release-v131/modern.json').read_bytes()).decode('ascii')}
subprocess.run(['gh', 'api', 'repos/' + repo + '/contents/modern.json', '--method', 'PUT', '--input', '-'], input=json.dumps(payload), text=True, check=True)
print('PASS Published release assets and verified downloads; modern installer update metadata now points to 131')
