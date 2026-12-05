import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';

export default function FocusScreen() {
  return (
    <ScreenSurface title="Focus" subtitle="Protect your attention and log focused sessions.">
      <InfoCard title="Porting in progress" description="This native screen will preserve the existing LifeOS behaviour and workspace fields. No new feature areas are being introduced." />
    </ScreenSurface>
  );
}
