import base64
import json
from pathlib import Path
import subprocess
import urllib.request

repo = 'Mc5mr/EquicordPrivatee'
tag = 'equicord-v25-133'
notes = "Mc5mr Equicord 133\n\n- Replaced the custom command dialog wrapper with Discord Modal and passed transition props to all command dialogs.\n- Removed the lower-left freeze control. The upper-right control now shows only a screen icon.\n- Added native desktop support that pauses only the account outgoing screenshare video and resumes from the same button. Voice and camera connections remain separate.\n- Restores stream hooks on resume, source change, disable and account change.\n\nValidation: Chromium tests cover all seven command tabs, access grant/revoke, pause, close and Escape, plus header icon placement; native connection tests cover stream routing and cleanup. TypeScript and packaged Windows installer checks passed.\n\nNative pause stops new video frames; preservation of the last image by a real remote viewer has not been verified. New viewers cannot receive a new frame while transmission is paused.\n\nClose Discord fully and run Reinstall / Repair with this installer.\n"
Path('release-v133/notes.md').write_text(notes, encoding='utf-8')
assets = ['release-v133/Mc5mr-Equicord-Installer.exe', 'release-v133/Mc5mr-Equicord-Installer.exe.sha256', 'release-v133/desktop.asar', 'release-v133/desktop.sha256']
existing = subprocess.run(['gh', 'release', 'view', tag, '--repo', repo], capture_output=True)
if existing.returncode == 0:
    raise RuntimeError('Release 133 already exists. Verify it before changing a published release.')
subprocess.run(['gh', 'release', 'create', tag, *assets, '--repo', repo, '--target', 'codex/release-133', '--title', 'Mc5mr Equicord 133', '--notes-file', 'release-v133/notes.md', '--latest'], check=True)
release = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/releases/tags/' + tag]))
feed = json.loads(Path('release-v133/modern.json').read_text())
for asset in feed['assets']:
    remote = next(item for item in release['assets'] if item['name'] == asset['name'])
    if remote['size'] != asset['size'] or remote.get('digest') != 'sha256:' + asset['sha256']:
        raise RuntimeError('Uploaded asset checksum does not match the tested build')
    url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + asset['name']
    with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=120) as response:
        if response.status != 200:
            raise RuntimeError('Anonymous download verification failed')
current = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/contents/modern.json?ref=main']))
payload = {'message': 'Publish verified Mc5mr 133 update metadata', 'branch': 'main', 'sha': current['sha'], 'content': base64.b64encode(Path('release-v133/modern.json').read_bytes()).decode('ascii')}
subprocess.run(['gh', 'api', 'repos/' + repo + '/contents/modern.json', '--method', 'PUT', '--input', '-'], input=json.dumps(payload), text=True, check=True)
print('PASS Published release assets and verified downloads; modern installer update metadata now points to 133')
