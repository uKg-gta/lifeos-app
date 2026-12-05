import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';
import { useLifeOSStore } from '../../src/store/lifeos-store';

export default function TasksScreen() {
  const tasks = useLifeOSStore((state) => state.workspace.tasks);
  return <ScreenSurface title="Tasks" subtitle="Today, upcoming, overdue, completed and no-date tasks.">
    <InfoCard title="Existing task records" description={`${tasks.length} tasks loaded. Task actions and all five filters are scheduled for the Core Productivity phase.`} />
  </ScreenSurface>;
}
