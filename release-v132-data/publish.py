import base64
import json
from pathlib import Path
import subprocess
import urllib.request

repo = 'Mc5mr/EquicordPrivatee'
tag = 'equicord-v25-132'
notes = "Mc5mr Equicord 132\n\n- Fixed the settings cloning error introduced by saved command profiles, which prevented plugin switches from saving.\n- Command profile updates now persist plain JSON values. The shared settings bridge also handles nested settings proxies.\n- Kept the original Equicord plugin switch and preserved command profiles, prefixes and access lists.\n\nValidation: reproduced the installed-client failure, verified the fix against an in-memory copy of existing settings, tested commands startup with the real SettingsStore, tested native switches with real React and Chromium, and checked TypeScript and packaged Windows assets.\n\nClose Discord fully, then run Reinstall / Repair with this installer.\n"
Path('release-v132/notes.md').write_text(notes, encoding='utf-8')
assets = ['release-v132/Mc5mr-Equicord-Installer.exe', 'release-v132/Mc5mr-Equicord-Installer.exe.sha256', 'release-v132/desktop.asar', 'release-v132/desktop.sha256']
existing = subprocess.run(['gh', 'release', 'view', tag, '--repo', repo], capture_output=True)
if existing.returncode == 0:
    raise RuntimeError('Release 132 already exists. Verify it before changing a published release.')
subprocess.run(['gh', 'release', 'create', tag, *assets, '--repo', repo, '--target', 'codex/release-132', '--title', 'Mc5mr Equicord 132', '--notes-file', 'release-v132/notes.md', '--latest'], check=True)
release = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/releases/tags/' + tag]))
feed = json.loads(Path('release-v132/modern.json').read_text())
for asset in feed['assets']:
    remote = next(item for item in release['assets'] if item['name'] == asset['name'])
    if remote['size'] != asset['size'] or remote.get('digest') != 'sha256:' + asset['sha256']:
        raise RuntimeError('Uploaded asset checksum does not match the tested build')
    url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + asset['name']
    with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=120) as response:
        if response.status != 200:
            raise RuntimeError('Anonymous download verification failed')
current = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/contents/modern.json?ref=main']))
payload = {'message': 'Publish verified Mc5mr 132 update metadata', 'branch': 'main', 'sha': current['sha'], 'content': base64.b64encode(Path('release-v132/modern.json').read_bytes()).decode('ascii')}
subprocess.run(['gh', 'api', 'repos/' + repo + '/contents/modern.json', '--method', 'PUT', '--input', '-'], input=json.dumps(payload), text=True, check=True)
print('PASS Published release assets and verified downloads; modern installer update metadata now points to 132')
