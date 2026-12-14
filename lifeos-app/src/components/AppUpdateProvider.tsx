import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  cancelApkDownload,
  checkForInstalledAppUpdate,
  downloadAndInstallApk,
  formatBytes,
  getInstalledAppVersion,
  getInstalledVersionCode,
  hasNativeApkUpdater,
  openReleaseInBrowser,
  type ApkDownloadProgress,
  type AppUpdateInfo,
} from '../services/app-updater';
import { RADII, TYPOGRAPHY } from '../theme/tokens';
import { useThemeTokens } from '../theme/use-theme';
import { AnimatedBar } from './Motion';
import { ActionButton } from './NativeUI';

type DownloadState = 'idle' | 'downloading' | 'permission_required' | 'error';

export type AppUpdateContextValue = {
  readonly currentVersion: string;
  readonly currentVersionCode: number;
  readonly checking: boolean;
  readonly availableUpdate: AppUpdateInfo | null;
  readonly lastCheckedAt: number | null;
  readonly checkError: string | null;
  readonly downloadState: DownloadState;
  readonly downloadProgress: ApkDownloadProgress | null;
  readonly downloadError: string | null;
  readonly checkNow: (options?: { readonly silent?: boolean }) => Promise<void>;
  readonly openUpdateModal: () => void;
};

const FALLBACK_CONTEXT: AppUpdateContextValue = {
  currentVersion: getInstalledAppVersion(),
  currentVersionCode: getInstalledVersionCode(),
  checking: false,
  availableUpdate: null,
  lastCheckedAt: null,
  checkError: null,
  downloadState: 'idle',
  downloadProgress: null,
  downloadError: null,
  checkNow: async () => undefined,
  openUpdateModal: () => undefined,
};

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null);

export function AppUpdateProvider({ children }: { readonly children: ReactNode }) {
  const theme = useThemeTokens();
  const currentVersion = getInstalledAppVersion();
  const currentVersionCode = getInstalledVersionCode();
  const [checking, setChecking] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateInfo | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [downloadState, setDownloadState] = useState<DownloadState>('idle');
  const [downloadProgress, setDownloadProgress] = useState<ApkDownloadProgress | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const dismissedVersionRef = useRef<number | null>(null);

  const checkNow = useCallback(async (options?: { readonly silent?: boolean }) => {
    setChecking(true);
    if (!options?.silent) setCheckError(null);
    try {
      const result = await checkForInstalledAppUpdate();
      setLastCheckedAt(Date.now());
      if (result.status === 'update_available') {
        setAvailableUpdate(result.update);
        setCheckError(null);
        if (!options?.silent || dismissedVersionRef.current !== result.update.versionCode) {
          setModalVisible(true);
        }
      } else if (result.status === 'up_to_date') {
        setAvailableUpdate(null);
        setCheckError(null);
      } else if (!options?.silent) {
        setCheckError(result.reason);
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const timer = setTimeout(() => {
      void checkNow({ silent: true });
    }, 2_500);
    return () => clearTimeout(timer);
  }, [checkNow]);

  const startUpdate = useCallback(async () => {
    if (!availableUpdate || downloadState === 'downloading') return;
    setDownloadError(null);
    setDownloadProgress(null);
    setDownloadState('downloading');
    try {
      const outcome = await downloadAndInstallApk(availableUpdate.apkUrl, (progress) => {
        setDownloadProgress(progress);
      });
      if (outcome === 'permission_required') {
        setDownloadState('permission_required');
      } else if (outcome === 'cancelled') {
        setDownloadState('idle');
        setDownloadProgress(null);
      } else {
        setDownloadState('idle');
      }
    } catch (error) {
      setDownloadState('error');
      setDownloadError(
        error instanceof Error
          ? error.message
          : 'Download failed. Try again or download in browser.',
      );
    }
  }, [availableUpdate, downloadState]);

  const cancelUpdate = useCallback(() => {
    cancelApkDownload();
    setDownloadState('idle');
    setDownloadProgress(null);
  }, []);

  const dismissModal = useCallback(() => {
    if (downloadState === 'downloading') return;
    if (availableUpdate) dismissedVersionRef.current = availableUpdate.versionCode;
    setModalVisible(false);
  }, [availableUpdate, downloadState]);

  const openUpdateModal = useCallback(() => {
    if (availableUpdate) {
      setDownloadError(null);
      setModalVisible(true);
    }
  }, [availableUpdate]);

  const value = useMemo<AppUpdateContextValue>(
    () => ({
      currentVersion,
      currentVersionCode,
      checking,
      availableUpdate,
      lastCheckedAt,
      checkError,
      downloadState,
      downloadProgress,
      downloadError,
      checkNow,
      openUpdateModal,
    }),
    [
      availableUpdate,
      checkError,
      checkNow,
      checking,
      currentVersion,
      currentVersionCode,
      downloadError,
      downloadProgress,
      downloadState,
      lastCheckedAt,
      openUpdateModal,
    ],
  );

  const percent =
    downloadProgress && downloadProgress.progress >= 0
      ? Math.round(downloadProgress.progress * 100)
      : null;

  return (
    <AppUpdateContext.Provider value={value}>
      {children}
      <Modal
        visible={modalVisible && availableUpdate !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={dismissModal}
      >
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={dismissModal} />
          {availableUpdate ? (
            <View
              accessibilityViewIsModal
              accessibilityLabel="New LifeOS update available"
              style={[
                styles.card,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.accentBorder,
                },
              ]}
            >
              <Text allowFontScaling style={[styles.eyebrow, { color: theme.accent }]}>
                NEW UPDATE AVAILABLE
              </Text>
              <Text allowFontScaling style={[styles.title, { color: theme.text }]}>
                {availableUpdate.title}
              </Text>
              <View style={styles.metaRow}>
                <View
                  style={[
                    styles.metaBadgeWrap,
                    { backgroundColor: theme.accentSoft, borderColor: theme.accentBorder },
                  ]}
                >
                  <Text allowFontScaling style={[styles.metaBadge, { color: theme.accent }]}>
                    {`Build ${currentVersionCode} → Build ${availableUpdate.versionCode}`}
                  </Text>
                </View>
                <Text allowFontScaling style={[styles.metaSize, { color: theme.muted }]}>
                  {formatBytes(availableUpdate.apkSizeBytes)}
                </Text>
              </View>
              <Text
                allowFontScaling
                style={[styles.notes, { color: theme.muted }]}
                numberOfLines={4}
              >
                {availableUpdate.releaseNotes}
              </Text>

              {downloadState === 'downloading' ? (
                <View style={styles.progressSection}>
                  <AnimatedBar
                    percent={percent ?? 15}
                    color={theme.accent}
                    trackColor={theme.surfaceHighest}
                    height={8}
                  />
                  <Text allowFontScaling style={[styles.progressLabel, { color: theme.text }]}>
                    {percent !== null ? `${percent}%` : 'Downloading…'}
                    {downloadProgress && downloadProgress.bytesWritten > 0
                      ? ` · ${formatBytes(downloadProgress.bytesWritten)} / ${formatBytes(
                          downloadProgress.totalBytes > 0
                            ? downloadProgress.totalBytes
                            : availableUpdate.apkSizeBytes,
                        )}`
                      : ''}
                  </Text>
                </View>
              ) : null}

              {downloadState === 'permission_required' ? (
                <View
                  style={[
                    styles.callout,
                    { backgroundColor: theme.accentTint, borderColor: theme.accentBorder },
                  ]}
                >
                  <Text allowFontScaling style={[styles.calloutText, { color: theme.text }]}>
                    Enable &quot;Allow from this source&quot; for LifeOS in Android Settings, then
                    return here and tap Update Now again.
                  </Text>
                </View>
              ) : null}

              {downloadError ? (
                <Text allowFontScaling style={[styles.error, { color: theme.danger }]}>
                  {downloadError}
                </Text>
              ) : null}

              <View style={styles.actions}>
                {downloadState === 'downloading' ? (
                  <ActionButton
                    label="Cancel download"
                    variant="secondary"
                    onPress={cancelUpdate}
                  />
                ) : (
                  <>
                    <ActionButton
                      label={hasNativeApkUpdater() ? 'Update now' : 'Download APK'}
                      onPress={() => void startUpdate()}
                    />
                    <ActionButton label="Later" variant="secondary" onPress={dismissModal} />
                    {downloadState === 'error' ? (
                      <ActionButton
                        label="Open in browser"
                        variant="secondary"
                        onPress={() => void openReleaseInBrowser(availableUpdate.apkUrl)}
                      />
                    ) : null}
                  </>
                )}
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </AppUpdateContext.Provider>
  );
}

export function useAppUpdate(): AppUpdateContextValue {
  return useContext(AppUpdateContext) ?? FALLBACK_CONTEXT;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 9, 12, 0.76)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: RADII.large,
    borderWidth: 1,
    padding: 20,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 8,
  },
  eyebrow: {
    fontSize: 11,
    fontFamily: TYPOGRAPHY.bodyBold,
    letterSpacing: 1.3,
  },
  title: {
    fontSize: 22,
    fontFamily: TYPOGRAPHY.displayExtraBold,
    letterSpacing: -0.4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaBadgeWrap: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  metaBadge: {
    fontSize: 11.5,
    fontFamily: TYPOGRAPHY.bodyBold,
  },
  metaSize: {
    fontSize: 12,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  notes: {
    fontSize: 13.5,
    lineHeight: 20,
    fontFamily: TYPOGRAPHY.body,
  },
  progressSection: {
    gap: 8,
    paddingTop: 4,
  },
  progressLabel: {
    fontSize: 12,
    fontFamily: TYPOGRAPHY.bodySemibold,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  callout: {
    borderWidth: 1,
    borderRadius: RADII.medium,
    padding: 12,
  },
  calloutText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  error: {
    fontSize: 12.5,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 4,
  },
});
