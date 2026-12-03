import base64
import json
from pathlib import Path
import subprocess
import urllib.request

repo = 'Mc5mr/EquicordPrivatee'
tag = 'equicord-v25-134'
notes = "Mc5mr Equicord 134\n\n- StreamGuard now blurs the complete private conversation, including its header, messages, composer and profile sidebar.\n- Removed the opaque full-window screen and visible cover text. Click anywhere inside the blurred DM to reveal it.\n- Navigation outside the conversation stays usable. The reveal click cannot activate a hidden button or link.\n- Opening another DM restores the blur; stopping the stream or disabling the plugin removes the blur and restores interaction.\n\nValidation: Chromium covers full-region blur, click and keyboard reveal, navigation, no click-through, DM changes, resizing, React replacing the chat root, stream stop and plugin cleanup. Existing command and settings regressions, TypeScript and Windows build checks passed.\n\nClose Discord fully and run Reinstall / Repair with this installer.\n"
Path('release-v134/notes.md').write_text(notes, encoding='utf-8')
assets = ['release-v134/Mc5mr-Equicord-Installer.exe', 'release-v134/Mc5mr-Equicord-Installer.exe.sha256', 'release-v134/desktop.asar', 'release-v134/desktop.sha256']
existing = subprocess.run(['gh', 'release', 'view', tag, '--repo', repo], capture_output=True)
if existing.returncode == 0:
    raise RuntimeError('Release 134 already exists. Verify it before changing a published release.')
subprocess.run(['gh', 'release', 'create', tag, *assets, '--repo', repo, '--target', 'codex/release-134', '--title', 'Mc5mr Equicord 134', '--notes-file', 'release-v134/notes.md', '--latest'], check=True)
release = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/releases/tags/' + tag]))
feed = json.loads(Path('release-v134/modern.json').read_text())
for asset in feed['assets']:
    remote = next(item for item in release['assets'] if item['name'] == asset['name'])
    if remote['size'] != asset['size'] or remote.get('digest') != 'sha256:' + asset['sha256']:
        raise RuntimeError('Uploaded asset checksum does not match the tested build')
    url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + asset['name']
    with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=120) as response:
        if response.status != 200:
            raise RuntimeError('Anonymous download verification failed')
current = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/contents/modern.json?ref=main']))
payload = {'message': 'Publish verified Mc5mr 134 update metadata', 'branch': 'main', 'sha': current['sha'], 'content': base64.b64encode(Path('release-v134/modern.json').read_bytes()).decode('ascii')}
subprocess.run(['gh', 'api', 'repos/' + repo + '/contents/modern.json', '--method', 'PUT', '--input', '-'], input=json.dumps(payload), text=True, check=True)
print('PASS Published release assets and verified downloads; modern installer update metadata now points to 134')
