import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';

export default function SettingsScreen() {
  return (
    <ScreenSurface title="Settings" subtitle="Appearance, planning and notification preferences.">
      <InfoCard title="Porting in progress" description="This native screen will preserve the existing LifeOS behaviour and workspace fields. No new feature areas are being introduced." />
    </ScreenSurface>
  );
}
