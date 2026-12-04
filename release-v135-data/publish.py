import base64
import json
from pathlib import Path
import subprocess
import urllib.request

repo = 'Mc5mr/EquicordPrivatee'
tag = 'equicord-v25-135'
notes = "Mc5mr Equicord 135\n\n- /delete and /delete-cancel now use local side-effect command dispatch instead of text-command sending. A DM pre-send veto prevents stray command text from being posted.\n- Deletion confirmation uses the current Discord Modal. Progress uses local notifications instead of synthetic chat messages and read acknowledgements. Own-message scope, count review, cancellation and bounded rate-limit retries are preserved.\n- Replay Buffer maps Discord native input IDs to Chromium microphone IDs, avoids silently selecting an unrelated default microphone, and reconnects when the Discord input changes.\n\nValidation: deletion tests cover DM/group scope, confirmation, counts, cancellation, account changes, errors and no command posts. A real Chromium Web Audio test records a synthetic microphone tone into both stereo WAV samples and the own-voice stem, tests enable/disable and input switching, and checks cleanup. No real messages were read or deleted and no physical microphone was recorded during testing. TypeScript and packaged Windows asset checks passed.\n\nClose Discord fully and run Reinstall / Repair.\n"
Path('release-v135/notes.md').write_text(notes, encoding='utf-8')
assets = ['release-v135/Mc5mr-Equicord-Installer.exe', 'release-v135/Mc5mr-Equicord-Installer.exe.sha256', 'release-v135/desktop.asar', 'release-v135/desktop.sha256']
existing = subprocess.run(['gh', 'release', 'view', tag, '--repo', repo], capture_output=True)
if existing.returncode == 0:
    raise RuntimeError('Release 135 already exists. Verify it before changing a published release.')
subprocess.run(['gh', 'release', 'create', tag, *assets, '--repo', repo, '--target', 'codex/release-135', '--title', 'Mc5mr Equicord 135', '--notes-file', 'release-v135/notes.md', '--latest'], check=True)
release = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/releases/tags/' + tag]))
feed = json.loads(Path('release-v135/modern.json').read_text())
for asset in feed['assets']:
    remote = next(item for item in release['assets'] if item['name'] == asset['name'])
    if remote['size'] != asset['size'] or remote.get('digest') != 'sha256:' + asset['sha256']:
        raise RuntimeError('Uploaded asset checksum does not match the tested build')
    url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + asset['name']
    with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=120) as response:
        if response.status != 200:
            raise RuntimeError('Anonymous download verification failed')
current = json.loads(subprocess.check_output(['gh', 'api', 'repos/' + repo + '/contents/modern.json?ref=main']))
payload = {'message': 'Publish verified Mc5mr 135 update metadata', 'branch': 'main', 'sha': current['sha'], 'content': base64.b64encode(Path('release-v135/modern.json').read_bytes()).decode('ascii')}
subprocess.run(['gh', 'api', 'repos/' + repo + '/contents/modern.json', '--method', 'PUT', '--input', '-'], input=json.dumps(payload), text=True, check=True)
print('PASS Published release assets and verified downloads; modern installer update metadata now points to 135')
