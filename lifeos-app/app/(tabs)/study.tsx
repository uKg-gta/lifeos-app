import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  ChoiceField,
  DatePickerField,
  EmptyState,
  Field,
  Metric,
  Panel,
  RecordRow,
  Sheet,
  TextButton,
} from '../../src/components/NativeUI';
import { dayKey, examDaysLeft } from '../../src/core/date-utils';
import { formatMinutes } from '../../src/core/format-utils';
import { studyTotals, syllabusProgress } from '../../src/core/study-utils';
import { validateStudySessionInput } from '../../src/core/entry-validation';
import { createRecordId } from '../../src/core/sync-core';
import type { Exam, StudySession, SyllabusItem } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';

const TOPIC_STATUSES: SyllabusItem['status'][] = ['Not started', 'In progress', 'Completed'];
const SESSION_TYPES = ['Reading', 'Lecture', 'Practice/Test', 'Revision', 'Other'];

export default function StudyScreen() {
  const workspace = useLifeOSStore((state) => state.workspace);
  const params = useLocalSearchParams<{ q?: string; quickAdd?: string }>();
  const router = useRouter();
  const searchQuery = typeof params.q === 'string' ? params.q : '';
  const [examName, setExamName] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [sheet, setSheet] = useState<'exam' | 'subject' | 'topic' | 'session' | null>(null);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [sessionSubject, setSessionSubject] = useState('');
  const [sessionTopic, setSessionTopic] = useState('');
  const [customActivity, setCustomActivity] = useState('');
  const [sessionMinutes, setSessionMinutes] = useState('45');
  const [sessionType, setSessionType] = useState('Reading');
  const [sessionDate, setSessionDate] = useState(dayKey());
  useEffect(() => {
    if (examName !== 'Semester 5') return;
    const existingForExam = new Set(
      workspace.syllabus
        .filter((item) => item.exam === examName && item.subject)
        .map((item) => item.subject),
    );
    const assignedElsewhere = new Set(
      workspace.syllabus
        .filter((item) => item.exam && item.exam !== examName && item.subject)
        .map((item) => item.subject),
    );
    const legacySubjects = [
      ...new Set([
        ...workspace.subjects,
        ...workspace.sessions.filter((item) => item.exam === examName).map((item) => item.subject),
      ]),
    ].filter(
      (subject) =>
        Boolean(subject) && !assignedElsewhere.has(subject) && !existingForExam.has(subject),
    );
    if (legacySubjects.length) {
      void workspaceSync.updateWorkspace((w) => {
        const existing = new Set(
          w.syllabus
            .filter((item) => item.exam === examName && item.subject)
            .map((item) => item.subject),
        );
        const assignedElsewhere = new Set(
          w.syllabus
            .filter((item) => item.exam && item.exam !== examName && item.subject)
            .map((item) => item.subject),
        );
        legacySubjects
          .filter((subject) => !existing.has(subject) && !assignedElsewhere.has(subject))
          .forEach((subject) =>
            w.syllabus.push({
              id: createRecordId(),
              subject,
              topic: '',
              status: 'Not started',
              revisions: 0,
              exam: examName,
            }),
          );
      });
    }
  }, [examName, workspace.syllabus, workspace.subjects, workspace.sessions]);

  const selectedExam = workspace.exams.find((item) => item.name === examName) ?? null;
  const examItems = workspace.syllabus.filter((item) => item.exam === examName && item.subject);
  const subjects = [...new Set(examItems.map((item) => item.subject))].sort((a, b) =>
    a.localeCompare(b),
  );
  const topics = examItems.filter((item) => item.topic);
  const groupedSubjects = subjects.map((subject) => ({
    name: subject,
    topics: topics.filter((item) => item.subject === subject),
  }));
  const sessions = workspace.sessions
    .filter((item) => (examName ? item.exam === examName : true))
    .sort((a, b) => b.date.localeCompare(a.date));
  const today = dayKey();
  const totals = studyTotals(workspace.sessions);
  const todayMinutes = totals.today;
  const weekMinutes = totals.week;
  const topicProgress = syllabusProgress(examItems);
  const completedTopics = topicProgress.completed;
  const topicPercent = topicProgress.percent;
  const selectedSubjectTopics = topics.filter((item) => item.subject === subjectName);
  const allSyllabusMatches = workspace.syllabus.filter((item) =>
    (item.subject + ' ' + item.topic + ' ' + (item.exam ?? ''))
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase()),
  );

  const openExamForm = (item?: Exam) => {
    setEditingExam(item ?? null);
    setExamTitle(item?.name ?? '');
    setExamDate(item?.date ?? '');
    setSheet('exam');
  };
  const saveExam = () => {
    const name = examTitle.trim();
    if (!name) {
      Alert.alert('Exam name required', 'Enter an exam name.');
      return;
    }
    if (examDate && !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) {
      Alert.alert('Invalid date', 'Use YYYY-MM-DD for the exam date.');
      return;
    }
    const oldName = editingExam?.name;
    void workspaceSync.updateWorkspace((w) => {
      if (editingExam) {
        const item = w.exams.find((x) => x.name === oldName);
        if (
          !item ||
          w.exams.some((x) => x.name.toLowerCase() === name.toLowerCase() && x.name !== oldName)
        )
          return;
        item.name = name;
        item.date = examDate;
        if (oldName !== name) {
          w.syllabus.forEach((row) => {
            if (row.exam === oldName) row.exam = name;
          });
          w.sessions.forEach((row) => {
            if (row.exam === oldName) row.exam = name;
          });
        }
      } else {
        if (w.exams.some((x) => x.name.toLowerCase() === name.toLowerCase())) return;
        w.exams.push({ name, date: examDate });
      }
    });
    setExamName(name);
    setSheet(null);
  };
  const deleteExam = () => {
    if (!selectedExam) return;
    Alert.alert(
      'Delete exam',
      `Delete ${selectedExam.name}? Its subjects, syllabus topics and linked sessions will also be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const removedExam = JSON.parse(JSON.stringify(selectedExam)) as typeof selectedExam;
            const removedTopics = JSON.parse(
              JSON.stringify(workspace.syllabus.filter((x) => x.exam === selectedExam.name)),
            ) as SyllabusItem[];
            const removedSessions = JSON.parse(
              JSON.stringify(workspace.sessions.filter((x) => x.exam === selectedExam.name)),
            ) as StudySession[];
            void workspaceSync.updateWorkspace((w) => {
              w.exams = w.exams.filter((x) => x.name !== removedExam.name);
              w.syllabus = w.syllabus.filter((x) => x.exam !== removedExam.name);
              w.sessions = w.sessions.filter((x) => x.exam !== removedExam.name);
            });
            useLifeOSStore.getState().showToast(`Deleted exam “${removedExam.name}”.`, () => {
              void workspaceSync.updateWorkspace((w) => {
                if (!w.exams.some((x) => x.name === removedExam.name)) w.exams.push(removedExam);
                for (const t of removedTopics) {
                  if (!w.syllabus.some((x) => x.id === t.id)) w.syllabus.push(t);
                }
                for (const s of removedSessions) {
                  if (!w.sessions.some((x) => x.id === s.id)) w.sessions.push(s);
                }
              });
            });
            setExamName('');
            setSubjectName('');
          },
        },
      ],
    );
  };
  const saveSubject = () => {
    const name = newSubject.trim();
    if (!examName) {
      Alert.alert('Select an exam', 'Choose an exam before adding subjects.');
      return;
    }
    if (!name) {
      Alert.alert('Subject required', 'Enter a subject name.');
      return;
    }
    if (subjects.some((item) => item.toLowerCase() === name.toLowerCase())) {
      Alert.alert('Already exists', 'This subject is already part of the selected exam.');
      return;
    }
    void workspaceSync.updateWorkspace((w) => {
      if (!w.subjects.includes(name)) w.subjects.push(name);
      w.syllabus.push({
        id: createRecordId(),
        subject: name,
        topic: '',
        status: 'Not started',
        revisions: 0,
        exam: examName,
      });
    });
    setSubjectName(name);
    setNewSubject('');
    setSheet(null);
  };
  const saveTopic = () => {
    if (!examName || !subjectName) {
      Alert.alert('Select a subject', 'Choose a subject in the current exam.');
      return;
    }
    if (!topicTitle.trim()) {
      Alert.alert('Topic required', 'Enter a syllabus topic.');
      return;
    }
    void workspaceSync.updateWorkspace((w) =>
      w.syllabus.push({
        id: createRecordId(),
        subject: subjectName,
        topic: topicTitle.trim(),
        status: 'Not started',
        revisions: 0,
        exam: examName,
      }),
    );
    setTopicTitle('');
    setSheet(null);
  };
  const setTopicStatus = (topic: SyllabusItem, status: SyllabusItem['status']) =>
    void workspaceSync.updateWorkspace((w) => {
      const item = w.syllabus.find((x) => x.id === topic.id);
      if (item) item.status = status;
    });
  const reviseTopic = (topic: SyllabusItem) =>
    void workspaceSync.updateWorkspace((w) => {
      const item = w.syllabus.find((x) => x.id === topic.id);
      if (item) item.revisions += 1;
    });
  const deleteTopic = (topic: SyllabusItem) => {
    const snapshot = JSON.parse(JSON.stringify(topic)) as SyllabusItem;
    void workspaceSync.updateWorkspace((w) => {
      w.syllabus = w.syllabus.filter((x) => x.id !== snapshot.id);
    });
    useLifeOSStore.getState().showToast(`Deleted topic “${snapshot.topic}”.`, () => {
      void workspaceSync.updateWorkspace((w) => {
        if (!w.syllabus.some((x) => x.id === snapshot.id)) w.syllabus.push(snapshot);
      });
    });
  };
  const saveSession = () => {
    const result = validateStudySessionInput(sessionMinutes, sessionDate);
    if (!result.ok) {
      Alert.alert('Check study session', result.error);
      return;
    }
    const { minutes, date } = result.value;
    const custom = customActivity.trim();
    void workspaceSync.updateWorkspace((w) =>
      w.sessions.unshift({
        id: createRecordId(),
        subject: custom ? '' : sessionSubject,
        topic: custom || sessionTopic.trim(),
        minutes,
        date,
        type: sessionType,
        exam: custom ? '' : examName || '',
      }),
    );
    setSheet(null);
    setSessionTopic('');
    setCustomActivity('');
  };
  useEffect(() => {
    if (params.quickAdd !== 'study') return;
    const handle = setTimeout(() => {
      setSessionSubject('');
      setSessionTopic('');
      setCustomActivity('');
      setSessionMinutes('45');
      setSessionType('Reading');
      setSessionDate(dayKey());
      setSheet('session');
      router.setParams({ quickAdd: undefined });
    }, 0);
    return () => clearTimeout(handle);
  }, [params.quickAdd, router]);

  const deleteSession = (session: StudySession) => {
    const snapshot = JSON.parse(JSON.stringify(session)) as StudySession;
    void workspaceSync.updateWorkspace((w) => {
      w.sessions = w.sessions.filter((x) => x.id !== snapshot.id);
    });
    useLifeOSStore.getState().showToast('Deleted study session.', () => {
      void workspaceSync.updateWorkspace((w) => {
        if (!w.sessions.some((x) => x.id === snapshot.id)) w.sessions.unshift(snapshot);
      });
    });
  };
  return (
    <ScreenSurface
      title="Study"
      subtitle="Exams, exam-scoped syllabus, revisions and study-session history."
      right={
        <ActionButton
          label="+ Log session"
          onPress={() => {
            setSessionSubject('');
            setSessionTopic('');
            setCustomActivity('');
            setSessionMinutes('45');
            setSessionType('Reading');
            setSessionDate(today);
            setSheet('session');
          }}
        />
      }
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric tinted label="Today" value={formatMinutes(todayMinutes)} />
        <Metric label="This week" value={formatMinutes(weekMinutes)} />
        <Metric label="Topics completed" value={`${completedTopics}/${topicProgress.total}`} />
        <Metric label="All sessions" value={String(workspace.sessions.length)} />
      </View>
      <Panel
        title="Exams"
        right={<ActionButton label="+ Add exam" onPress={() => openExamForm()} />}
      >
        {workspace.exams.length ? (
          <ChoiceField
            value={examName || 'None'}
            options={['None', ...workspace.exams.map((x) => x.name)]}
            onChange={(v) => {
              setExamName(String(v) === 'None' ? '' : String(v));
              setSubjectName('');
            }}
          />
        ) : (
          <EmptyState text="Create an exam before adding exam-specific subjects and topics." />
        )}
        {selectedExam ? (
          <View style={{ gap: 8 }}>
            <BodyText
              text={
                selectedExam.date
                  ? `${examDaysLeft(selectedExam.date)} days remaining · ${selectedExam.date}`
                  : 'No exam date set'
              }
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextButton label="Edit exam" onPress={() => openExamForm(selectedExam)} />
              <TextButton label="Delete exam" danger onPress={deleteExam} />
            </View>
          </View>
        ) : null}
      </Panel>
      <Panel title="Find syllabus">
        <Field
          label="Search all exams"
          value={searchQuery}
          onChangeText={(value) => router.setParams({ q: value })}
          placeholder="Search subjects and topics"
        />
      </Panel>
      {searchQuery.trim() ? (
        <Panel title="Syllabus search results">
          {allSyllabusMatches.length ? (
            allSyllabusMatches.map((item) => (
              <RecordRow
                key={item.id}
                title={item.topic || item.subject}
                subtitle={item.exam ? `${item.exam} · ${item.subject}` : item.subject}
                onPress={() => {
                  setExamName(item.exam ?? '');
                  setSubjectName(item.subject);
                  router.setParams({ q: '' });
                }}
              />
            ))
          ) : (
            <EmptyState text="No syllabus entries match your search." />
          )}
        </Panel>
      ) : examName ? (
        <Panel
          title="Syllabus"
          right={
            subjectName ? (
              <TextButton label="← All subjects" onPress={() => setSubjectName('')} />
            ) : (
              <ActionButton
                label="+ Subject"
                onPress={() => {
                  setNewSubject('');
                  setSheet('subject');
                }}
              />
            )
          }
        >
          {subjectName ? (
            <>
              <BodyText text={subjectName} strong size={15} />
              <ActionButton
                label="+ Add topic"
                onPress={() => {
                  setTopicTitle('');
                  setSheet('topic');
                }}
              />
              {selectedSubjectTopics.length ? (
                selectedSubjectTopics.map((topic) => (
                  <RecordRow
                    key={topic.id}
                    title={topic.topic}
                    subtitle={`${topic.status} · ${topic.revisions} revisions`}
                    right={
                      <View style={{ alignItems: 'flex-end', gap: 5 }}>
                        <ChoiceField
                          value={topic.status}
                          options={TOPIC_STATUSES}
                          onChange={(v) => setTopicStatus(topic, v as SyllabusItem['status'])}
                        />
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TextButton label="Revise ↻" onPress={() => reviseTopic(topic)} />
                          <TextButton label="Delete" danger onPress={() => deleteTopic(topic)} />
                        </View>
                      </View>
                    }
                  />
                ))
              ) : (
                <EmptyState text="No topics yet. Add a topic for this subject." />
              )}
            </>
          ) : groupedSubjects.length ? (
            groupedSubjects.map((group) => {
              const completed = group.topics.filter((topic) => topic.status === 'Completed').length;
              return (
                <RecordRow
                  key={group.name}
                  title={group.name}
                  subtitle={`${group.topics.length} topics · ${completed} completed`}
                  right={<TextButton label="Open ›" onPress={() => setSubjectName(group.name)} />}
                  onPress={() => setSubjectName(group.name)}
                />
              );
            })
          ) : (
            <EmptyState text="No subjects yet for this exam. Add the first subject." />
          )}
          <BodyText
            text={`${completedTopics} of ${topics.length} topics completed · ${topicPercent}%`}
            muted
          />
        </Panel>
      ) : (
        <EmptyState text="Select or create an exam, then add subjects." />
      )}
      <Panel title={examName ? `Sessions · ${examName}` : 'Study sessions'}>
        {sessions.length ? (
          sessions.slice(0, 30).map((session) => (
            <RecordRow
              key={session.id}
              title={
                session.subject
                  ? `${session.subject}${session.topic ? ` · ${session.topic}` : ''}`
                  : session.topic || 'No subject'
              }
              subtitle={`${session.date} · ${session.type || 'Study'}${session.topic && !session.subject ? ' · Custom activity' : ''}`}
              right={
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <BodyText text={formatMinutes(session.minutes)} />
                  <TextButton label="Delete" danger onPress={() => deleteSession(session)} />
                </View>
              }
            />
          ))
        ) : (
          <EmptyState
            text={
              examName ? 'No sessions logged for this exam yet.' : 'No study sessions recorded yet.'
            }
          />
        )}
      </Panel>
      <Sheet
        visible={sheet === 'exam'}
        title={editingExam ? 'Edit exam' : 'New exam'}
        onClose={() => setSheet(null)}
        onSave={saveExam}
      >
        <Field
          label="Exam name"
          value={examTitle}
          onChangeText={setExamTitle}
          placeholder="e.g. CUET PG"
        />
        <DatePickerField
          label="Exam date (optional)"
          value={examDate}
          onChange={setExamDate}
          optional
        />
      </Sheet>
      <Sheet
        visible={sheet === 'subject'}
        title="Add subject"
        onClose={() => setSheet(null)}
        onSave={saveSubject}
      >
        <BodyText text={`Adding a subject to ${examName}`} />
        <Field
          label="Subject name"
          value={newSubject}
          onChangeText={setNewSubject}
          placeholder="Subject"
        />
      </Sheet>
      <Sheet
        visible={sheet === 'topic'}
        title={`Add topic · ${subjectName}`}
        onClose={() => setSheet(null)}
        onSave={saveTopic}
      >
        <Field
          label="Topic name"
          value={topicTitle}
          onChangeText={setTopicTitle}
          placeholder="Topic"
        />
      </Sheet>
      <Sheet
        visible={sheet === 'session'}
        title="Log study session"
        onClose={() => setSheet(null)}
        onSave={saveSession}
      >
        <BodyText
          text={
            examName
              ? `Exam: ${examName}`
              : 'No exam selected. Session can be logged without an exam.'
          }
          muted
        />
        <ChoiceField
          label="Subject (optional)"
          value={sessionSubject || 'None'}
          options={['None', ...subjects]}
          onChange={(v) => {
            setSessionSubject(String(v) === 'None' ? '' : String(v));
            setSessionTopic('');
          }}
        />
        <ChoiceField
          label="Topic (optional)"
          value={sessionTopic || 'None'}
          options={[
            'None',
            ...topics.filter((item) => item.subject === sessionSubject).map((item) => item.topic),
          ]}
          onChange={(v) => setSessionTopic(String(v) === 'None' ? '' : String(v))}
        />
        <Field
          label="Custom activity (optional)"
          value={customActivity}
          onChangeText={setCustomActivity}
          placeholder="e.g. Reading a personal development book"
        />
        <Field
          label="Duration (minutes)"
          value={sessionMinutes}
          onChangeText={setSessionMinutes}
          keyboardType="numeric"
        />
        <ChoiceField
          label="Session type"
          value={sessionType}
          options={SESSION_TYPES}
          onChange={(v) => setSessionType(String(v))}
        />
        <DatePickerField label="Session date" value={sessionDate} onChange={setSessionDate} />
        <BodyText
          text="A custom activity is recorded independently, without linking an exam or syllabus subject."
          muted
        />
      </Sheet>
    </ScreenSurface>
  );
}
