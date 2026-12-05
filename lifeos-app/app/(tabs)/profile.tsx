import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';

export default function ProfileScreen() {
  return (
    <ScreenSurface title="Profile" subtitle="Your LifeOS account and profile details.">
      <InfoCard title="Porting in progress" description="This native screen will preserve the existing LifeOS behaviour and workspace fields. No new feature areas are being introduced." />
    </ScreenSurface>
  );
}
