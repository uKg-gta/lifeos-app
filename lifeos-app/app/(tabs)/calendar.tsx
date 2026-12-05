import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';

export default function CalendarScreen() {
  return (
    <ScreenSurface title="Calendar" subtitle="Your Monday-first week at a glance.">
      <InfoCard title="Porting in progress" description="This native screen will preserve the existing LifeOS behaviour and workspace fields. No new feature areas are being introduced." />
    </ScreenSurface>
  );
}
