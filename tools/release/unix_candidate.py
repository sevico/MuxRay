"""Build and verify Linux and macOS desktop ZIP candidates on native hosts."""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

from candidate import (
    HERE, binary_metadata, check_source, collect_audit, contained_file, public_text,
    read_json, relative_name, require, run, sha, validate_audit, validate_version, write_json,
)

TARGETS = {
    'linux-x64': ('linux', 'amd64', ['desktop', 'webkit2_41', 'production']),
    'macos-arm64': ('darwin', 'arm64', ['desktop', 'production']),
    'macos-x64': ('darwin', 'amd64', ['desktop', 'production']),
}
MAC_APP = 'MuxRay.app'
MAC_BINARY = MAC_APP + '/Contents/MacOS/MuxRay'
MAC_PLIST = MAC_APP + '/Contents/Info.plist'
MAC_RESOURCES = MAC_APP + '/Contents/_CodeSignature/CodeResources'


def name_for(version, target):
    validate_version(version)
    return f'MuxRay-v{version}-{target}-candidate'


def binary_name(target):
    return 'MuxRay' if target == 'linux-x64' else MAC_BINARY


def bundle_info(version):
    bundle_version = re.match(r'\d+\.\d+\.\d+', version)[0]
    return {
        'CFBundleExecutable': 'MuxRay',
        'CFBundleIdentifier': 'com.sevico.muxray',
        'CFBundleName': 'MuxRay',
        'CFBundlePackageType': 'APPL',
        'CFBundleShortVersionString': bundle_version,
        'CFBundleVersion': bundle_version,
        'NSHighResolutionCapable': True,
    }


def make_app(exe, stage, version):
    binary = stage / MAC_BINARY
    binary.parent.mkdir(parents=True)
    shutil.copyfile(exe, binary)
    binary.chmod(0o755)
    with (stage / MAC_PLIST).open('xb') as stream:
        plistlib.dump(bundle_info(version), stream)
    app = stage / MAC_APP
    run(['codesign', '--force', '--sign', '-', app], stage)
    run(['codesign', '--verify', '--strict', app], stage)
    return binary


def build(args):
    repo, output = args.repo.resolve(), args.output.resolve()
    target = args.target
    goos, goarch, tags = TARGETS[target]
    name = name_for(args.version, target)
    require(sys.platform == goos, f'Build {target} on a native {goos} host.')
    check_source(repo, args.commit)
    require(not output.is_relative_to(repo) or output.is_relative_to(repo / '.cache'),
            'Repository output must be under .cache/.')
    output.mkdir(parents=True, exist_ok=False)
    env = dict(os.environ, GOFLAGS='-mod=readonly', GOWORK='off', GOENV='off', GOOS=goos,
               GOARCH=goarch, CGO_ENABLED='1', PYTHONOPTIMIZE='', PYTHONDONTWRITEBYTECODE='1', GOTELEMETRY='off')
    require(run(['go', 'env', 'GOHOSTARCH'], repo / 'desktop', env).strip() == goarch,
            f'Build {target} with a native {goarch} Go toolchain.')
    # Wails defaults to a WebView2 strategy even for Linux and macOS targets.
    command = ['wails', 'build', '-platform', f'{goos}/{goarch}', '-nopackage', '-trimpath', '-webview2=',
               '-ldflags', '-X github.com/sevico/muxray/internal/buildinfo.Version=' + args.version]
    if goos == 'linux':
        command += ['-tags', 'webkit2_41']
    with (output / 'build.log').open('w', encoding='utf-8') as log:
        if subprocess.run(command, cwd=repo / 'desktop', env=env, stdout=log, stderr=subprocess.STDOUT).returncode:
            raise ValueError('Wails build failed. See build.log.')
    for binding in (repo / 'desktop/frontend/wailsjs/go').rglob('*'):
        if binding.is_file():
            binding.chmod(0o644)
    check_source(repo, args.commit)

    stage = output / 'package' / name
    stage.mkdir(parents=True)
    compiled = contained_file(repo, 'desktop/build/bin/MuxRay')
    if goos == 'darwin':
        exe = make_app(compiled, stage, args.version)
    else:
        exe = stage / 'MuxRay'
        shutil.copyfile(compiled, exe)
        exe.chmod(0o755)
        require('not found' not in run(['ldd', exe], stage), 'The executable has unresolved runtime libraries.')

    raw = run(['go', 'version', '-m', exe], repo / 'desktop', env)
    metadata = binary_metadata(raw, goos=goos, goarch=goarch, tags=tags)
    audit = output / 'license-audit'
    collect_audit(repo, exe, audit, raw, metadata, env)
    check_source(repo, args.commit)
    _, licenses = validate_audit(audit, exe, metadata, repo)
    for path in sorted(licenses):
        destination = stage / path
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(audit / path, destination)
    shutil.copyfile(repo / 'LICENSE', stage / 'LICENSE')
    usage = ('On Ubuntu 24.04 install libgtk-3-0t64 and libwebkit2gtk-4.1-0, then run ./MuxRay.\n'
             if goos == 'linux' else 'Open MuxRay.app on macOS. This test bundle uses ad hoc signing and has no Apple notarization.\n')
    (stage / 'README.txt').write_text(
        f'MuxRay {args.version} desktop candidate ({target})\n\n{usage}'
        'Open a local FLV file to inspect tags, codec fields and raw bytes.\n'
        'See BUILD-INFO.json for the source commit and third-party notices for license details.\n', encoding='utf-8')
    assets = package(stage, output, target, args.version, args.commit, metadata, licenses)
    verify(assets, target, commit=args.commit, version=args.version)
    print(f'Package verified: {assets / (name + ".zip")}')


def package(stage, output, target, version, commit, metadata, licenses):
    goos, _, tags = TARGETS[target]
    name = name_for(version, target)
    files = licenses | {'LICENSE', 'README.txt', binary_name(target)}
    if goos == 'darwin':
        files |= {MAC_PLIST, MAC_RESOURCES}
    require({path.relative_to(stage).as_posix() for path in stage.rglob('*') if path.is_file()} == files,
            'Unexpected package contents.')
    info = {'schemaVersion': 1, 'product': 'MuxRay', 'version': version, 'status': 'candidate',
            'sourceCommit': commit, 'sourceURL': 'https://github.com/sevico/MuxRay/tree/' + commit,
            'platform': target, 'archiveRoot': name, 'license': 'MIT',
            'build': {'goVersion': metadata['goVersion'], 'buildTags': tags, 'trimpath': True,
                      'signing': 'ad-hoc' if goos == 'darwin' else 'none'},
            'files': {path: {'bytes': (stage / path).stat().st_size, 'sha256': sha(stage / path)} for path in sorted(files)}}
    write_json(stage / 'BUILD-INFO.json', info)
    assets = output / 'assets'
    assets.mkdir()
    info_name = f'BUILD-INFO-{target}.json'
    shutil.copyfile(stage / 'BUILD-INFO.json', assets / info_name)
    archive = assets / (name + '.zip')
    with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zipped:
        for path in sorted(files | {'BUILD-INFO.json'}):
            member = zipfile.ZipInfo(f'{name}/{path}', (1980, 1, 1, 0, 0, 0))
            member.create_system = 3
            member.compress_type = zipfile.ZIP_DEFLATED
            member.external_attr = (0o100755 if path == binary_name(target) else 0o100644) << 16
            zipped.writestr(member, contained_file(stage, path).read_bytes())
    (assets / f'SHA256SUMS-{target}.txt').write_text(
        ''.join(f'{sha(assets / path)}  {path}\n' for path in (archive.name, info_name)), encoding='ascii')
    return assets


def verify(assets, target, *, commit=None, version=None):
    assets = assets.resolve()
    info_name = f'BUILD-INFO-{target}.json'
    info_path = contained_file(assets, info_name)
    public_text(info_path)
    info = read_json(info_path)
    require(info['schemaVersion'] == 1 and info['product'] == 'MuxRay' and info['license'] == 'MIT'
            and info['platform'] == target and info['status'] == 'candidate',
            'Unexpected package metadata.')
    name = name_for(info['version'], target)
    require(info['archiveRoot'] == name and re.fullmatch('[0-9a-f]{40}', info['sourceCommit'])
            and info['sourceURL'] == 'https://github.com/sevico/MuxRay/tree/' + info['sourceCommit'],
            'Unexpected archive identity.')
    require(commit is None or info['sourceCommit'] == commit, 'Unexpected source commit.')
    require(version is None or info['version'] == version, 'Unexpected package version.')
    signing = 'none' if target == 'linux-x64' else 'ad-hoc'
    require(info['build']['signing'] == signing and info['build']['trimpath'] is True,
            'Unexpected signing or trimpath declaration.')
    archive = contained_file(assets, f'{name}.zip')
    sums = contained_file(assets, f'SHA256SUMS-{target}.txt')
    require(set(assets.iterdir()) == {archive, info_path, sums}, 'Unexpected candidate assets.')
    checksums = sums.read_text(encoding='ascii')
    require(checksums == ''.join(f'{sha(path)}  {path.name}\n' for path in (archive, info_path)), 'Checksum mismatch.')
    binary = binary_name(target)
    required = {binary, 'LICENSE', 'README.txt', 'license-inventory.json', 'THIRD-PARTY-NOTICES.txt'}
    if target != 'linux-x64':
        required |= {MAC_PLIST, MAC_RESOURCES}
    require(required <= set(info['files']), 'Missing required package files.')
    expected = {f'{name}/{path}' for path in info['files']} | {f'{name}/BUILD-INFO.json'}
    require(len({path.casefold() for path in expected}) == len(expected), 'Archive paths collide.')
    for path in expected:
        relative_name(path)
    with tempfile.TemporaryDirectory(prefix='muxray-desktop-verify-') as temporary, zipfile.ZipFile(archive) as zipped:
        members = zipped.infolist()
        require(len(members) == len(expected) and set(zipped.namelist()) == expected, 'Unexpected archive members.')
        require(len(members) <= 1000 and sum(member.file_size for member in members) <= 512 * 1024 * 1024,
                'Archive exceeds package bounds.')
        for member in members:
            expected_mode = 0o100755 if member.filename == f'{name}/{binary}' else 0o100644
            require(member.create_system == 3 and member.external_attr >> 16 == expected_mode,
                    'Unexpected archive file mode.')
        zipped.extractall(temporary)
        stage = Path(temporary) / name
        exe = contained_file(stage, binary)
        exe.chmod(0o755)
        require((stage / 'BUILD-INFO.json').read_bytes() == info_path.read_bytes(), 'Embedded metadata differs.')
        for path, entry in info['files'].items():
            file = contained_file(stage, path)
            require(sha(file) == entry['sha256'] and file.stat().st_size == entry['bytes'], 'Extracted file mismatch.')
            if path not in (binary, MAC_PLIST, MAC_RESOURCES):
                public_text(file)
        goos, goarch, tags = TARGETS[target]
        metadata = binary_metadata(run(['go', 'version', '-m', exe], stage), goos=goos, goarch=goarch, tags=tags)
        require(info['build']['buildTags'] == tags and info['build']['goVersion'] == metadata['goVersion'],
                'Unexpected production build metadata.')
        _, licenses = validate_audit(stage, exe, metadata)
        approved = licenses | {'LICENSE', 'README.txt', binary}
        if target != 'linux-x64':
            approved |= {MAC_PLIST, MAC_RESOURCES}
            with contained_file(stage, MAC_PLIST).open('rb') as stream:
                require(plistlib.load(stream) == bundle_info(info['version']), 'Unexpected macOS bundle metadata.')
            if sys.platform == 'darwin':
                run(['codesign', '--verify', '--strict', stage / MAC_APP], stage)
        require(set(info['files']) == approved, 'Unapproved package contents.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    create = commands.add_parser('build')
    create.add_argument('--repo', type=Path, default=HERE.parents[1])
    create.add_argument('--target', choices=TARGETS, required=True)
    create.add_argument('--version', required=True)
    create.add_argument('--commit', required=True)
    create.add_argument('--output', type=Path, required=True)
    check = commands.add_parser('verify')
    check.add_argument('--target', choices=TARGETS, required=True)
    check.add_argument('--assets', type=Path, required=True)
    check.add_argument('--commit', help='require this exact source commit')
    check.add_argument('--version', help='require this exact package version')
    args = parser.parse_args()
    try:
        if args.command == 'build':
            build(args)
        else:
            verify(args.assets.resolve(), args.target, commit=args.commit, version=args.version)
            print(f'Package verified for {args.target}.')
    except (ValueError, OSError, KeyError, plistlib.InvalidFileException,
            subprocess.CalledProcessError, zipfile.BadZipFile) as error:
        parser.exit(1, 'Package failed: ' + str(error) + '\n')


if __name__ == '__main__':
    main()
