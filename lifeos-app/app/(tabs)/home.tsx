import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';
import { useLifeOSStore } from '../../src/store/lifeos-store';

export default function HomeScreen() {
  const workspace = useLifeOSStore((state) => state.workspace);
  const taskCount = workspace.tasks.length;
  const habitCount = workspace.habits.length;
  const sessionMinutes = workspace.sessions.reduce((total, item) => total + item.minutes, 0);
  return (
    <ScreenSurface title="Good to see you" subtitle="Your day, in one place.">
      <InfoCard title="Native foundation" description="Your account and workspace are connected through the existing LifeOS Supabase backend. The productivity pages are being ported in the next phases." />
      <InfoCard title="Workspace loaded" description={`${taskCount} tasks · ${habitCount} habits · ${workspace.goals.length} goals · ${sessionMinutes} study minutes recorded in the current workspace snapshot.`} />
      <InfoCard title="Data safety" description="The native app keeps the original workspace model and revision-aware merge rules. It does not add a separate Projects screen; the existing Goals screen remains the only goal-management experience." />
    </ScreenSurface>
  );
}
