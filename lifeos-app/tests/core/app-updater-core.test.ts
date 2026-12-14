import { describe, expect, it, vi } from 'vitest';
import {
  buildRawAppConfigUrl,
  checkForAppUpdate,
  formatBytes,
  parseCommitShaFromBody,
  parseExplicitVersionCode,
  selectLatestApkRelease,
  type GitHubReleaseRecord,
} from '../../src/core/app-updater-core';

const SAMPLE_SHA = '1234567890abcdef1234567890abcdef12345678';

function makeRelease(overrides: Partial<GitHubReleaseRecord> = {}): GitHubReleaseRecord {
  return {
    tag_name: 'preview-12-1',
    name: 'LifeOS Preview #12',
    body: `Automated signed Android preview APK. Source branch: main. Source commit: ${SAMPLE_SHA}.`,
    draft: false,
    prerelease: true,
    html_url: 'https://github.com/uKg-gta/lifeos-app/releases/tag/preview-12-1',
    published_at: '2026-12-14T10:00:00Z',
    assets: [
      {
        name: 'lifeos-preview.apk',
        size: 48 * 1024 * 1024,
        browser_download_url:
          'https://github.com/uKg-gta/lifeos-app/releases/download/preview-12-1/lifeos-preview.apk',
      },
    ],
    ...overrides,
  };
}

describe('app-updater-core', () => {
  it('parses source commit SHA and explicit versionCode from release notes', () => {
    expect(parseCommitShaFromBody(`Source commit: ${SAMPLE_SHA}.`)).toBe(SAMPLE_SHA);
    expect(parseCommitShaFromBody('No sha here')).toBeNull();
    expect(parseExplicitVersionCode('versionCode: 9')).toBe(9);
    expect(parseExplicitVersionCode('versionCode=14')).toBe(14);
    expect(parseExplicitVersionCode('no version code')).toBeNull();
  });

  it('builds the raw app.json URL for lifeos-app', () => {
    expect(buildRawAppConfigUrl(SAMPLE_SHA)).toBe(
      `https://raw.githubusercontent.com/uKg-gta/lifeos-app/${SAMPLE_SHA}/lifeos-app/app.json`,
    );
  });

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(50 * 1024 * 1024)).toBe('50.0 MB');
  });

  it('skips draft releases and selects the latest release with an HTTPS APK asset', () => {
    const draft = makeRelease({ draft: true, tag_name: 'draft-1' });
    const noApk = makeRelease({ tag_name: 'notes-only', assets: [] });
    const valid = makeRelease({ tag_name: 'preview-12-1' });
    const picked = selectLatestApkRelease([draft, noApk, valid]);
    expect(picked?.release.tag_name).toBe('preview-12-1');
    expect(picked?.apkAsset.name).toBe('lifeos-preview.apk');
  });

  it('detects a newer release by reading lifeos-app/app.json at the release commit SHA', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const href = String(url);
      if (href.includes('/releases')) {
        return new Response(JSON.stringify([makeRelease()]), { status: 200 });
      }
      if (href === buildRawAppConfigUrl(SAMPLE_SHA)) {
        return new Response(JSON.stringify({ expo: { android: { versionCode: 4 } } }), {
          status: 200,
        });
      }
      return new Response('not found', { status: 404 });
    });

    const result = await checkForAppUpdate({
      currentVersionCode: 2,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(result.status).toBe('update_available');
    if (result.status === 'update_available') {
      expect(result.update.versionCode).toBe(4);
      expect(result.update.apkName).toBe('lifeos-preview.apk');
    }
  });

  it('reports up_to_date when remote versionCode is not newer than installed build', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify([makeRelease({ body: 'versionCode: 2' })]), { status: 200 }),
    );
    const result = await checkForAppUpdate({
      currentVersionCode: 2,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(result).toEqual({
      status: 'up_to_date',
      currentVersionCode: 2,
      latestVersionCode: 2,
    });
  });

  it('returns unavailable on GitHub API HTTP failure', async () => {
    const fetchMock = vi.fn(async () => new Response('rate limited', { status: 403 }));
    const result = await checkForAppUpdate({
      currentVersionCode: 2,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(result.status).toBe('unavailable');
  });
});
