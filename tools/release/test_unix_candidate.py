"""Portable package tests. Native codesign and actual window launches run on macOS."""
import plistlib
import shutil
from unittest.mock import patch
import zipfile

import candidate as c
from test_candidate import CandidateFixture, COMMIT, RAW
import unix_candidate as unix

VERSION = '0.2.2-rc.1'


class UnixCandidateTest(CandidateFixture):
    def make_assets(self, target, *, plist_version=VERSION):
        goos, arch, tags = unix.TARGETS[target]
        raw = (RAW.replace('windows', goos).replace('amd64', arch)
               .replace(','.join(c.TAGS), ','.join(tags)))
        self.inventory['auditedBinary']['buildTags'] = tags
        self.save_inventory()
        metadata = c.binary_metadata(raw, goos=goos, goarch=arch, tags=tags)
        _, notices = c.validate_audit(self.audit, self.exe, metadata, self.repo)
        out = self.output / target
        stage = out / 'stage'
        shutil.copytree(self.audit, stage)
        shutil.copyfile(self.repo / 'LICENSE', stage / 'LICENSE')
        (stage / 'README.txt').write_text('Test usage', encoding='utf-8')
        if goos == 'darwin':
            (stage / unix.MAC_BINARY).parent.mkdir(parents=True)
            (stage / unix.MAC_PLIST).write_bytes(plistlib.dumps(unix.bundle_info(plist_version)))
            (stage / unix.MAC_RESOURCES).parent.mkdir()
            (stage / unix.MAC_RESOURCES).write_bytes(b'test signature')
        shutil.copyfile(self.exe, stage / unix.binary_name(target))
        return unix.package(stage, out, target, VERSION, COMMIT, metadata, notices), raw

    def test_round_trip_each_native_platform(self):
        for target in unix.TARGETS:
            with self.subTest(target=target):
                assets, raw = self.make_assets(target)
                with patch.object(unix, 'run', return_value=raw):
                    unix.verify(assets, target, version=VERSION, commit=COMMIT)
                with zipfile.ZipFile(next(assets.glob('*.zip'))) as archive:
                    executable = unix.name_for(VERSION, target) + '/' + unix.binary_name(target)
                    self.assertEqual([e.filename for e in archive.infolist() if e.external_attr >> 16 & 0o111],
                                     [executable])

    def test_unix_build_tags_and_architecture_are_not_interchangeable(self):
        for target, (goos, arch, tags) in unix.TARGETS.items():
            with self.subTest(target=target):
                _, raw = self.make_assets(target)
                for invalid in (raw.replace('production', 'production,wv2runtime.error'),
                                raw.replace('production', 'production,production'),
                                raw.replace('GOARCH=' + arch, 'GOARCH=386'),
                                raw.replace('GOOS=' + goos, 'GOOS=windows')):
                    with self.assertRaises(ValueError):
                        c.binary_metadata(invalid, goos=goos, goarch=arch, tags=tags)

    def test_expected_revision_and_version(self):
        assets, _ = self.make_assets('linux-x64')
        with self.assertRaisesRegex(ValueError, 'source commit'):
            unix.verify(assets, 'linux-x64', commit='b' * 40)
        with self.assertRaisesRegex(ValueError, 'package version'):
            unix.verify(assets, 'linux-x64', version='0.2.1')

    def test_missing_execute_bit_even_with_updated_checksum(self):
        assets, _ = self.make_assets('linux-x64')
        path = next(assets.glob('*.zip'))
        with zipfile.ZipFile(path) as source:
            files = [(item, source.read(item)) for item in source.infolist()]
        old_hash = c.sha(path)
        with zipfile.ZipFile(path, 'w') as archive:
            for item, data in files:
                item.external_attr = 0o100644 << 16
                archive.writestr(item, data)
        sums = assets / 'SHA256SUMS-linux-x64.txt'
        sums.write_text(sums.read_text(encoding='ascii').replace(old_hash, c.sha(path)), encoding='ascii')
        with self.assertRaisesRegex(ValueError, 'file mode'):
            unix.verify(assets, 'linux-x64')

    def test_mac_bundle_version_bound_to_candidate(self):
        target = 'macos-arm64'
        assets, raw = self.make_assets(target, plist_version='0.1.0')
        with patch.object(unix, 'run', return_value=raw), self.assertRaisesRegex(ValueError, 'bundle metadata'):
            unix.verify(assets, target)

    def test_extra_asset_rejected(self):
        assets, _ = self.make_assets('macos-x64')
        (assets / 'build.log').touch()
        with self.assertRaisesRegex(ValueError, 'candidate assets'):
            unix.verify(assets, 'macos-x64')

    def test_signing_label_cannot_claim_developer_id(self):
        assets, _ = self.make_assets('macos-arm64')
        path = assets / 'BUILD-INFO-macos-arm64.json'
        info = c.read_json(path)
        info['build']['signing'] = 'developer-id'
        c.write_json(path, info)
        with self.assertRaisesRegex(ValueError, 'signing'):
            unix.verify(assets, 'macos-arm64')
