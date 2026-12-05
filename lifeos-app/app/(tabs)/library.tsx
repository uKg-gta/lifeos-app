import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';

export default function LibraryScreen() {
  return (
    <ScreenSurface title="Library" subtitle="Books, articles, research and other resources.">
      <InfoCard title="Porting in progress" description="This native screen will preserve the existing LifeOS behaviour and workspace fields. No new feature areas are being introduced." />
    </ScreenSurface>
  );
}
