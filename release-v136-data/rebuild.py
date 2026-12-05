import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import urllib.request

root = Path('release-v136-data')
manifest = json.loads((root / 'manifest.json').read_text())
sha256 = lambda content: hashlib.sha256(content).hexdigest()
parts = []
for part in manifest['patch']['parts']:
    name = part['name']
    if Path(name).name != name or not name.startswith('part-'):
        raise RuntimeError('Invalid distribution part path')
    content = (root / name).read_bytes()
    if len(content) != part['size'] or sha256(content) != part['sha256']:
        raise RuntimeError('Distribution part checksum mismatch')
    parts.append(content)
patch = b''.join(parts)
if len(patch) != manifest['patch']['size'] or sha256(patch) != manifest['patch']['sha256']:
    raise RuntimeError('Distribution patch checksum mismatch')
expected_url = 'https://github.com/Mc5mr/EquicordPrivatee/releases/download/equicord-v25-135/Mc5mr-Equicord-Installer.exe'
if manifest['baseline']['url'] != expected_url:
    raise RuntimeError('Unexpected baseline download source')
with urllib.request.urlopen(expected_url, timeout=120) as response:
    baseline = response.read()
if sha256(baseline) != manifest['baseline']['sha256']:
    raise RuntimeError('Baseline checksum mismatch')
with tempfile.TemporaryDirectory() as directory:
    folder = Path(directory)
    subprocess.run(['git', 'init', directory], check=True)
    subprocess.run(['git', '-C', directory, 'config', 'core.autocrlf', 'false'], check=True)
    (folder / 'Installer.exe').write_bytes(baseline)
    diff = folder / 'release.patch'
    diff.write_bytes(patch)
    subprocess.run(['git', '-C', directory, 'apply', '--binary', '--check', str(diff)], check=True)
    subprocess.run(['git', '-C', directory, 'apply', '--binary', str(diff)], check=True)
    executable = (folder / 'Installer.exe').read_bytes()
archive = executable[manifest['archive']['offset']:manifest['archive']['offset'] + manifest['archive']['size']]
if len(archive) != manifest['archive']['size'] or sha256(archive) != manifest['archive']['sha256']:
    raise RuntimeError('Embedded archive checksum mismatch')
output = Path('release-v136')
output.mkdir(exist_ok=True)
(output / 'Mc5mr-Equicord-Installer.exe').write_bytes(executable)
(output / 'desktop.asar').write_bytes(archive)
(output / 'Mc5mr-Equicord-Installer.exe.sha256').write_bytes((sha256(executable) + '\n').encode('ascii'))
(output / 'desktop.sha256').write_bytes((sha256(archive) + '\n').encode('ascii'))
for asset in manifest['assets']:
    content = (output / asset['name']).read_bytes()
    if len(content) != asset['size'] or sha256(content) != asset['sha256']:
        raise RuntimeError('Reassembled asset does not match the verified build: ' + asset['name'])
feed = {'tag_name': manifest['tag_name'], 'draft': False, 'prerelease': False, 'assets': manifest['assets']}
(output / 'modern.json').write_text(json.dumps(feed, indent=2) + '\n')
print('PASS Reassembled installer and embedded client exactly match the tested private build', manifest['sourceCommit'])
