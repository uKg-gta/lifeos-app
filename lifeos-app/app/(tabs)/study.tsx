import { InfoCard, ScreenSurface } from '../../src/components/ScreenSurface';

export default function StudyScreen() {
  return (
    <ScreenSurface title="Study" subtitle="Exams, exam-scoped syllabus and study sessions.">
      <InfoCard title="Porting in progress" description="This native screen will preserve the existing LifeOS behaviour and workspace fields. No new feature areas are being introduced." />
    </ScreenSurface>
  );
}
