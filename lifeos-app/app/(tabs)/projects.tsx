import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';
import { useLifeOSStore } from '../../src/store/lifeos-store';

export default function GoalsScreen() {
  const goals = useLifeOSStore((state) => state.workspace.goals);
  return <ScreenSurface title="Goals" subtitle="Long-term outcomes and the steps that move them forward.">
    <InfoCard title="Existing goals" description={`${goals.length} goals loaded. Goal details, sub-goals, status and timeline are ported in the Goals phase. This is the existing Goals screen, not a separate Projects feature.`} />
  </ScreenSurface>;
}
