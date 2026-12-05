import base64
import json
from pathlib import Path
import subprocess
import urllib.request

repo = 'Mc5mr/EquicordPrivatee'
tag = 'equicord-v25-136'
notes = "Mc5mr Equicord 136\n\n- PlatformSpoofer now patches the current Gateway IDENTIFY properties, including browser and OS for iOS/Android, while preserving unrelated connection fields. An unused preconnected desktop socket is closed so a fresh identification uses the selected platform. Existing settings and original source credits are retained.\n- Added DraftVault: local draft revision history, comparison, restoration into the composer, and optional JSON backups. Histories are separated by account and the dialog closes on account reconnect. Source: d12w/DraftVault at 91282282146cebf8cb7be2893cddc1d99a4c7ee3, GPL-3.0-or-later.\n- Added BetterRes: custom screen share resolutions and frame rates, configured in normal plugin settings. Existing stream preset metadata is preserved. Source: kamaras, theokyr/vencord-plugins at 576f2bb4415c827accd6d1bc8f77a67a2eb87828, GPL-3.0-or-later.\n\nValidation: current Discord Gateway and stream-quality function fixtures, draft autosave/recovery/account isolation/import bounds/cleanup, previous UI/delete/replay regressions, TypeScript and Windows asset integrity checks. Gateway fixtures use synthetic data without live account connections. The remote presence icon and delivered encoder quality still require live-session verification. Both new additions are opt-in.\n\nClose Discord fully, run Reinstall / Repair, enable the plugins you want, then fully restart Discord after changing PlatformSpoofer or BetterRes settings.\n"
Path('release-v136/notes.md').write_text(notes, encoding='utf-8')
assets = ['release-v136/Mc5mr-Equicord-Installer.exe', 'release-v136/Mc5mr-Equicord-Installer.exe.sha256', 'release-v136/desktop.asar', 'release-v136/desktop.sha256']
existing = subprocess.run(['gh', 'release', 'view', tag, '--repo', repo], capture_output=True)
if existing.returncode == 0:
    raise RuntimeError('Release 136 already exists. Verify it before changing a published release.')
subprocess.run(['gh', 'release', 'create', tag, *assets, '--repo', repo, '--target', 'codex/release-136', '--title', 'Mc5mr Equicord 136', '--notes-file', 'release-v136/notes.md', '--latest'], check=True)
release = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/releases/tags/' + tag]))
feed = json.loads(Path('release-v136/modern.json').read_text())
for asset in feed['assets']:
    remote = next(item for item in release['assets'] if item['name'] == asset['name'])
    if remote['size'] != asset['size'] or remote.get('digest') != 'sha256:' + asset['sha256']:
        raise RuntimeError('Uploaded asset checksum does not match the tested build')
    url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + asset['name']
    with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=120) as response:
        if response.status != 200:
            raise RuntimeError('Anonymous download verification failed')
current = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/contents/modern.json?ref=main']))
payload = {'message': 'Publish verified Mc5mr 136 update metadata', 'branch': 'main', 'sha': current['sha'], 'content': base64.b64encode(Path('release-v136/modern.json').read_bytes()).decode('ascii')}
subprocess.run(['gh', 'api', 'repos/' + repo + '/contents/modern.json', '--method', 'PUT', '--input', '-'], input=json.dumps(payload), text=True, check=True)
print('PASS Published release assets and verified downloads; modern installer update metadata now points to 136')
