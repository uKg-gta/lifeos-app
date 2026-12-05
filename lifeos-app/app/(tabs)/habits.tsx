import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';
import { useLifeOSStore } from '../../src/store/lifeos-store';

export default function HabitsScreen() {
  const habits = useLifeOSStore((state) => state.workspace.habits);
  return <ScreenSurface title="Habits" subtitle="Build consistency through small daily actions.">
    <InfoCard title="Existing habit records" description={`${habits.length} habits loaded with their frequency, weekday selections and check-in history preserved.`} />
  </ScreenSurface>;
}
