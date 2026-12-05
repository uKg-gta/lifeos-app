import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';

export default function NotesScreen() {
  return (
    <ScreenSurface title="Notes" subtitle="Keep useful thoughts and references together.">
      <InfoCard title="Porting in progress" description="This native screen will preserve the existing LifeOS behaviour and workspace fields. No new feature areas are being introduced." />
    </ScreenSurface>
  );
}
