import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/** Web document shell only. All application screens remain React Native components. */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#111315" />
        <meta
          name="description"
          content="Your personal command centre for planning, study, focus, notes and finance."
        />
        <link rel="manifest" href="./manifest.json" />
        <link rel="icon" href="./favicon.png" />
        <title>LifeOS</title>
      </head>
      <body>
        <ScrollViewStyleReset />
        {children}
      </body>
    </html>
  );
}
