import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { join, basename, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";

const repo = "Mc5mr/EquicordPrivatee";
const tag = "equicord-v25-137";
const source = "ddae3db326fc39ac749b3a1e5c77530a7a8aadba";
const baselineURL = "https://github.com/" + repo + "/releases/download/equicord-v25-136/Mc5mr-Equicord-Installer.exe";
const baselineHash = "c19eaf1d658e275e1f8c10d5a10c864a35ebb6540997ad2f03700e9c29ab2016";
const installerHash = "1e98f8e6745375b88efaab878b3defde70a68f02d31efb5d679ceb248cda9e5f";
const input = resolve("release-v137-data");
const output = resolve("release-v137");
const sha256 = value => createHash("sha256").update(value).digest("hex");
const manifest = JSON.parse(readFileSync(join(input, "manifest.json"), "utf8"));
const names = ["Mc5mr-Equicord-Installer.exe", "Mc5mr-Equicord-Installer.exe.sha256", "desktop.asar", "desktop.sha256"];
assert.equal(manifest.tag_name, tag);
assert.equal(manifest.sourceCommit, source);
assert.equal(manifest.baseline.url, baselineURL);
assert.equal(manifest.baseline.sha256, baselineHash);
assert.deepEqual(manifest.assets.map(asset => asset.name).sort(), [...names].sort());
assert.equal(manifest.assets.find(asset => asset.name.endsWith(".exe")).sha256, installerHash);
assert.ok(manifest.patch.parts.length > 0 && manifest.patch.parts.length <= 100);
const parts = manifest.patch.parts.map(part => {
    assert.equal(basename(part.name), part.name);
    assert.match(part.name, /^part-\d{3}\.txt$/);
    const bytes = readFileSync(join(input, part.name));
    assert.equal(bytes.length, part.size, "Distribution part size: " + part.name);
    assert.equal(sha256(bytes), part.sha256, "Distribution part checksum: " + part.name);
    return bytes;
});
const patch = Buffer.concat(parts);
assert.equal(patch.length, manifest.patch.size);
assert.equal(sha256(patch), manifest.patch.sha256);
const baselineResponse = await fetch(baselineURL, { signal: AbortSignal.timeout(120000) });
assert.equal(baselineResponse.status, 200);
const baseline = Buffer.from(await baselineResponse.arrayBuffer());
assert.equal(sha256(baseline), baselineHash);
const temporary = mkdtempSync(join(tmpdir(), "mc5mr-release137-"));
const git = (...args) => execFileSync("git", ["-C", temporary, ...args], { encoding: "utf8" });
git("init", "--quiet");
git("config", "core.autocrlf", "false");
const temporaryInstaller = join(temporary, "Installer.exe");
const patchPath = join(temporary, "release.patch");
writeFileSync(temporaryInstaller, baseline);
writeFileSync(patchPath, patch);
git("apply", "--binary", "--check", patchPath);
git("apply", "--binary", patchPath);
const installer = readFileSync(temporaryInstaller);
assert.equal(installer.subarray(0, 2).toString("ascii"), "MZ");
assert.equal(sha256(installer), installerHash);
assert.ok(Number.isSafeInteger(manifest.archive.offset) && manifest.archive.offset >= 0);
assert.ok(Number.isSafeInteger(manifest.archive.size) && manifest.archive.size > 0);
assert.ok(manifest.archive.offset + manifest.archive.size <= installer.length);
const archive = installer.subarray(manifest.archive.offset, manifest.archive.offset + manifest.archive.size);
assert.equal(archive.length, manifest.archive.size);
assert.equal(sha256(archive), manifest.archive.sha256);
mkdirSync(output, { recursive: true });
writeFileSync(join(output, names[0]), installer);
writeFileSync(join(output, names[1]), sha256(installer) + "\n");
writeFileSync(join(output, names[2]), archive);
writeFileSync(join(output, names[3]), sha256(archive) + "\n");
for (const asset of manifest.assets) {
    assert.equal(basename(asset.name), asset.name);
    const bytes = readFileSync(join(output, asset.name));
    assert.equal(bytes.length, asset.size, asset.name + " size");
    assert.equal(sha256(bytes), asset.sha256, asset.name + " checksum");
}
const feed = { tag_name: tag, draft: false, prerelease: false, assets: manifest.assets };
writeFileSync(join(output, "modern.json"), JSON.stringify(feed, null, 2) + "\n");
console.log("PASS Reconstructed installer and embedded client match the successful Windows build", source);
if (process.argv.includes("--verify-only")) process.exit(0);

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const getRelease = () => JSON.parse(gh("api", "repos/" + repo + "/releases/tags/" + tag));
const checkRemoteAssets = release => {
    assert.equal(release.tag_name, tag);
    assert.equal(release.prerelease, false);
    assert.equal(release.assets.length, names.length);
    for (const asset of manifest.assets) {
        const remote = release.assets.find(item => item.name === asset.name);
        assert.ok(remote, "Missing uploaded asset " + asset.name);
        assert.equal(remote.size, asset.size);
        assert.equal(remote.digest, "sha256:" + asset.sha256, "Uploaded checksum " + asset.name);
    }
};
let existing;
try { existing = getRelease(); } catch { /* gh create below still fails if lookup failed for a reason other than 404. */ }
if (existing) {
    // Never overwrite another publication or mutate its files.
    checkRemoteAssets(existing);
    assert.equal(existing.draft, false, "An existing draft needs explicit inspection before publishing");
    console.log("PASS Existing published release already matches the verified distribution");
} else {
    const notes = join(input, "notes.md");
    assert.match(process.env.GITHUB_SHA ?? "", /^[a-f0-9]{40}$/);
    gh("release", "create", tag, ...names.map(name => join(output, name)), "--repo", repo,
        "--target", process.env.GITHUB_SHA, "--title", "Mc5mr Equicord 137", "--notes-file", notes, "--draft");
    checkRemoteAssets(getRelease());
    gh("release", "edit", tag, "--repo", repo, "--draft=false", "--latest");
    assert.equal(getRelease().draft, false);
}
for (const asset of manifest.assets) {
    const url = "https://github.com/" + repo + "/releases/download/" + tag + "/" + asset.name;
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    assert.equal(response.status, 200, "Anonymous download " + asset.name);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.length, asset.size);
    assert.equal(sha256(bytes), asset.sha256, "Public download checksum " + asset.name);
}
console.log("PASS Published release 137: all four anonymous downloads match the tested Windows build");

