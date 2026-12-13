import { useEffect, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  DatePickerField,
  EmptyState,
  Field,
  Metric,
  Panel,
  RecordRow,
  SelectField,
  Sheet,
  TextButton,
} from '../../src/components/NativeUI';
import { examCountdownLabel } from '../../src/core/date-utils';
import { formatMinutes } from '../../src/core/format-utils';
import { studyTotals, syllabusProgress } from '../../src/core/study-utils';
import { createRecordId } from '../../src/core/sync-core';
import type { StudySession, SyllabusItem } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { RADII, TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

const TOPIC_STATUSES: SyllabusItem['status'][] = ['Not started', 'In progress', 'Completed'];

export default function StudyScreen() {
  const workspace = useLifeOSStore((state) => state.workspace);
  const theme = useThemeTokens();
  const params = useLocalSearchParams<{ q?: string }>();
  const router = useRouter();
  const searchQuery = typeof params.q === 'string' ? params.q : '';
  const [examName, setExamName] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [sheet, setSheet] = useState<'exam' | 'subject' | 'topic' | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [topicSubject, setTopicSubject] = useState('');
  const [topicTitle, setTopicTitle] = useState('');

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
        const assigned = new Set(
          w.syllabus
            .filter((item) => item.exam && item.exam !== examName && item.subject)
            .map((item) => item.subject),
        );
        legacySubjects
          .filter((subject) => !existing.has(subject) && !assigned.has(subject))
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
  const totals = studyTotals(workspace.sessions);
  const topicProgress = syllabusProgress(examItems);
  const selectedSubjectTopics = topics.filter((item) => item.subject === subjectName);
  const allSyllabusMatches = searchQuery.trim()
    ? workspace.syllabus.filter((item) =>
        `${item.subject} ${item.topic} ${item.exam ?? ''}`
          .toLowerCase()
          .includes(searchQuery.trim().toLowerCase()),
      )
    : [];

  const openExamForm = () => {
    setExamTitle('');
    setExamDate('');
    setSheet('exam');
  };

  const saveExam = () => {
    const name = examTitle.trim();
    if (!name) {
      Alert.alert('Exam name required', 'Enter an exam name.');
      return;
    }
    if (examDate && !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) {
      Alert.alert('Invalid date', 'Select a valid exam date.');
      return;
    }
    if (workspace.exams.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
      Alert.alert('Already exists', 'An exam with this name already exists.');
      return;
    }
    void workspaceSync.updateWorkspace((w) => {
      if (w.exams.some((x) => x.name.toLowerCase() === name.toLowerCase())) return;
      w.exams.push({ name, date: examDate });
    });
    setExamName(name);
    setSubjectName('');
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

  const openTopicForm = () => {
    if (!examName) return;
    if (!subjects.length) {
      Alert.alert('Add a subject first', 'Create a subject before adding syllabus topics.');
      return;
    }
    setTopicSubject(subjectName || subjects[0] || '');
    setTopicTitle('');
    setSheet('topic');
  };

  const saveTopic = () => {
    const chosenSubject = topicSubject || subjectName;
    if (!examName || !chosenSubject) {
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
        subject: chosenSubject,
        topic: topicTitle.trim(),
        status: 'Not started',
        revisions: 0,
        exam: examName,
      }),
    );
    setSubjectName(chosenSubject);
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

  const countdownText = selectedExam?.date ? examCountdownLabel(selectedExam.date) : 'Exam in —';

  return (
    <ScreenSurface
      title="Exams"
      titleSize={34}
      subtitle="Create an exam workspace to organise its syllabus, revisions and study sessions."
      right={<ActionButton label="+ Add exam" onPress={openExamForm} />}
    >
      <View style={styles.toolbar}>
        <View style={styles.examRow}>
          <View style={styles.examSelectWrap}>
            <SelectField
              value={examName}
              placeholder="Select an exam"
              options={[
                { value: '', label: 'Select an exam' },
                ...workspace.exams.map((item) => ({ value: item.name, label: item.name })),
              ]}
              onChange={(value) => {
                setExamName(value);
                setSubjectName('');
              }}
            />
          </View>
          <ActionButton
            label="Delete"
            variant="danger"
            disabled={!selectedExam}
            onPress={deleteExam}
          />
        </View>
        <View
          style={[
            styles.countdownPill,
            { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
          ]}
        >
          <Text allowFontScaling style={[styles.countdownText, { color: theme.muted }]}>
            {countdownText}
          </Text>
        </View>
      </View>

      <View style={styles.metricsRow}>
        <Metric
          label="Study this week"
          value={formatMinutes(totals.week)}
          detail="Weekly target: 7 × your saved daily target"
        />
        <Metric
          label="Syllabus complete"
          value={`${topicProgress.percent}%`}
          detail="Completed topics count equally"
        />
        <Metric
          label="Sessions logged"
          value={String(workspace.sessions.length)}
          detail="Manual logs and timer sessions"
        />
      </View>

      {searchQuery.trim() ? (
        <Panel
          title={`Syllabus matches for “${searchQuery.trim()}”`}
          right={<TextButton label="Clear" onPress={() => router.setParams({ q: '' })} />}
        >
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
      ) : null}

      <Panel
        title="Syllabus overview"
        right={
          examName ? (
            <View style={styles.headerActions}>
              <TextButton
                label="+ Subject"
                onPress={() => {
                  setNewSubject('');
                  setSheet('subject');
                }}
              />
              <TextButton label="+ Topic" onPress={openTopicForm} />
            </View>
          ) : null
        }
      >
        {!examName ? (
          <EmptyState text="Select or create an exam, then add subjects." />
        ) : !subjects.length ? (
          <EmptyState text="No subjects yet. Add the first subject for this exam." />
        ) : subjectName ? (
          <View style={styles.subjectDetail}>
            <View style={styles.subjectDetailHead}>
              <TextButton label="← All subjects" onPress={() => setSubjectName('')} />
              <BodyText text={subjectName} strong size={15} />
            </View>
            {selectedSubjectTopics.length ? (
              selectedSubjectTopics.map((topic, index) => (
                <View
                  key={topic.id}
                  style={[
                    styles.topicRow,
                    index < selectedSubjectTopics.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.topicInfo}>
                    <Text allowFontScaling style={[styles.topicTitle, { color: theme.text }]}>
                      {topic.topic}
                    </Text>
                    <Text allowFontScaling style={[styles.topicSub, { color: theme.muted }]}>
                      {topic.subject} · {topic.revisions} revisions
                    </Text>
                  </View>
                  <View style={styles.topicControls}>
                    <View style={styles.statusSelect}>
                      <SelectField
                        value={topic.status}
                        options={TOPIC_STATUSES}
                        onChange={(value) => setTopicStatus(topic, value as SyllabusItem['status'])}
                      />
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Record a revision"
                      onPress={() => reviseTopic(topic)}
                      style={styles.iconBtn}
                    >
                      <Feather name="rotate-cw" size={16} color={theme.accent} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Delete topic"
                      onPress={() => deleteTopic(topic)}
                      style={styles.iconBtn}
                    >
                      <Feather name="x" size={17} color={theme.danger} />
                    </Pressable>
                  </View>
                </View>
              ))
            ) : (
              <EmptyState text="No topics yet. Add a topic for this subject." />
            )}
          </View>
        ) : (
          groupedSubjects.map((group) => {
            const completed = group.topics.filter((topic) => topic.status === 'Completed').length;
            return (
              <RecordRow
                key={group.name}
                title={group.name}
                subtitle={`${group.topics.length} topics · ${completed} completed`}
                right={<Feather name="chevron-right" size={18} color={theme.muted} />}
                onPress={() => setSubjectName(group.name)}
              />
            );
          })
        )}
      </Panel>

      <Sheet
        visible={sheet === 'exam'}
        title="Add exam"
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
        <BodyText text={`Adding a subject to ${examName}`} muted />
        <Field
          label="Subject name"
          value={newSubject}
          onChangeText={setNewSubject}
          placeholder="Subject"
        />
      </Sheet>

      <Sheet
        visible={sheet === 'topic'}
        title="Add topic"
        onClose={() => setSheet(null)}
        onSave={saveTopic}
      >
        <SelectField
          label="Subject"
          value={topicSubject}
          options={subjects}
          onChange={setTopicSubject}
        />
        <Field
          label="Topic name"
          value={topicTitle}
          onChangeText={setTopicTitle}
          placeholder="Topic"
        />
      </Sheet>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    gap: 10,
  },
  examRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  examSelectWrap: {
    flex: 1,
    minWidth: 0,
  },
  countdownPill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  countdownText: {
    fontSize: 12.5,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  subjectDetail: {
    gap: 6,
  },
  subjectDetailHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  topicRow: {
    paddingVertical: 10,
    gap: 8,
  },
  topicInfo: {
    gap: 2,
  },
  topicTitle: {
    fontSize: 14,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  topicSub: {
    fontSize: 12,
    fontFamily: TYPOGRAPHY.body,
  },
  topicControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusSelect: {
    flex: 1,
    minWidth: 130,
  },
  iconBtn: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
