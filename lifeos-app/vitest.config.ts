import { defineConfig } from 'vitest/config';
import { reactNative } from 'vitest-native';

export default defineConfig({
  plugins: [reactNative()],
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: { reporter: ['text', 'lcov'] },
  },
});
