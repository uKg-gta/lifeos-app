import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';

export default function FinanceScreen() {
  return (
    <ScreenSurface title="Finance" subtitle="Transactions, budgets, assets and net worth.">
      <InfoCard title="Porting in progress" description="This native screen will preserve the existing LifeOS behaviour and workspace fields. No new feature areas are being introduced." />
    </ScreenSurface>
  );
}
