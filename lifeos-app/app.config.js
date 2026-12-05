/* eslint-disable @typescript-eslint/no-require-imports -- Expo loads this config as CommonJS */
const baseConfig = require('./app.json').expo;

module.exports = () => {
  const plugins = [...(baseConfig.plugins ?? [])];
  const iosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME?.trim();

  // The no-Firebase Google Sign-In config plugin only registers the iOS URL
  // scheme. Android uses the package's native autolinking; web uses Supabase
  // OAuth. Do not invent an iOS OAuth identifier just to export those targets.
  if (iosUrlScheme) {
    plugins.push([
      '@react-native-google-signin/google-signin',
      { iosUrlScheme },
    ]);
  }

  return { ...baseConfig, plugins };
};
