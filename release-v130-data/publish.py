import base64
import json
from pathlib import Path
import subprocess
import urllib.request

repo = 'Mc5mr/EquicordPrivatee'
tag = 'equicord-v25-130'
notes = '''تحديث Mc5mr 130

- إصلاح حفظ تشغيل الإضافات وإيقافها واستدعاء دورة التشغيل، مع رجوع الحالة عند فشل التشغيل.
- إصلاح مساحة النقر على المفتاح مع الأسماء الطويلة والواجهات العربية والنوافذ الضيقة.
- 71 أمرًا مع بادئة افتراضية !5mr قابلة للتغيير لكل حساب، وإعطاء وسحب الوصول من اللوحة أو قائمة الشخص.
- إرسال صورة CustomStreamPreview المختارة عند بدء الشير وعند حفظ صورة جديدة، دون انتظار اللقطة الدورية، مع احترام مهلة Discord عند تحديد معدل الطلبات.
- تحديث أساس Equicord إلى 1.15.20.0 عند c767df9f14ae59fd5a29e037a5e57d27836d1ba6، مع دمج تعديلات النسخة الخاصة.
- إضافة SecretGuard وSuspiciousLinks وScreenShareAlert وNoDraftLengthLimit وExtendedPushToTalk. اسم Mc5mr ظاهر في الإضافات المنقولة، مع حفظ تراخيصها ونسبتها الأصلية في المصدر.

تعليق آخر فريم: يعمل لمسار WebRTC المدعوم فقط. شير Discord المكتبي عبر المحرك الأصلي غير مدعوم؛ البلوقن يوضح ذلك ولا يعتبر الشير معلّقًا. لم يتم اختبار البث المكتبي مع مشاهد ثانٍ.

التحقق: اختبارات التشغيل والبادئة والوصول والمعاينة والتراجع عند الفشل، واختبار مساحة المفتاح بالماوس ولوحة المفاتيح في Chromium بالعربية والإنجليزية، وفحص TypeScript وبناء العميل والمثبت، وتطابق الحزمة المضمّنة وSHA256.

أغلق Discord بالكامل ثم استخدم Reinstall / Repair بالمثبت الجديد. أعد تشغيل Discord لتطبيق الإضافات التي تعتمد على رقع عند البدء.
'''
Path('release-v130/notes.md').write_text(notes, encoding='utf-8')
assets = ['release-v130/Mc5mr-Equicord-Installer.exe', 'release-v130/Mc5mr-Equicord-Installer.exe.sha256', 'release-v130/desktop.asar', 'release-v130/desktop.sha256']
existing = subprocess.run(['gh', 'release', 'view', tag, '--repo', repo], capture_output=True)
if existing.returncode == 0:
    raise RuntimeError('Release 130 already exists. Verify it before changing a published release.')
subprocess.run(['gh', 'release', 'create', tag, *assets, '--repo', repo, '--target', 'codex/release-130', '--title', 'Mc5mr Equicord 130', '--notes-file', 'release-v130/notes.md', '--latest'], check=True)
release = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/releases/tags/' + tag]))
feed = json.loads(Path('release-v130/modern.json').read_text())
for asset in feed['assets']:
    remote = next(item for item in release['assets'] if item['name'] == asset['name'])
    if remote['size'] != asset['size'] or remote.get('digest') != 'sha256:' + asset['sha256']:
        raise RuntimeError('Uploaded asset checksum does not match the tested build')
    url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + asset['name']
    with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=120) as response:
        if response.status != 200:
            raise RuntimeError('Anonymous download verification failed')
current = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/contents/modern.json?ref=main']))
payload = {'message': 'Publish verified Mc5mr 130 update metadata', 'branch': 'main', 'sha': current['sha'], 'content': base64.b64encode(Path('release-v130/modern.json').read_bytes()).decode('ascii')}
subprocess.run(['gh', 'api', 'repos/' + repo + '/contents/modern.json', '--method', 'PUT', '--input', '-'], input=json.dumps(payload), text=True, check=True)
print('PASS Published release assets and verified downloads; modern installer update metadata now points to 130')
