import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PressableScale } from '@/components/PressableScale';

const COLORS = {
  background: '#111A3E',
  card: '#1A2753',
  cardSelected: '#B4E66B',
  white: '#F8FAFF',
  mutedWhite: '#B8C2DF',
  navyText: '#17234E',
  secondary: '#B4E66B',
};

const TOPICS = [
  { id: 'introduction', vi: 'Giới thiệu bản thân', en: 'Introduce yourself' },
  { id: 'daily-routine', vi: 'Thói quen hằng ngày', en: 'Daily routine' },
  { id: 'coworkers', vi: 'Chào hỏi đồng nghiệp', en: 'Greet a coworker' },
  { id: 'job', vi: 'Nói về công việc', en: 'Talk about your job' },
  { id: 'tasks', vi: 'Mô tả công việc', en: 'Describe your tasks' },
  { id: 'update', vi: 'Cập nhật tiến độ', en: 'Give a work update' },
  { id: 'help', vi: 'Nhờ giúp đỡ', en: 'Ask for help' },
  { id: 'repeat', vi: 'Nhờ nhắc lại', en: 'Ask someone to repeat' },
  { id: 'meeting', vi: 'Sắp xếp cuộc họp', en: 'Schedule a meeting' },
  { id: 'custom', vi: 'Tự chọn chủ đề', en: 'Choose your own topic' },
];

export default function TopicSelectionScreen() {
  const params = useLocalSearchParams<{ topic?: string; prompt?: string; lessonId?: string }>();
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const selectedTopic = params.topic
    ? { vi: params.topic, en: params.prompt ?? params.topic }
    : TOPICS.find((topic) => topic.id === selectedTopicId);

  function handleContinue() {
    if (!selectedTopic) return;
    router.push({
      pathname: '/TrangLuyenNoi',
      params: { topic: selectedTopic.vi, prompt: selectedTopic.en, ...(params.lessonId ? { lessonId: params.lessonId } : {}) },
    });
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />

      <View style={styles.page}>
        <View style={styles.header}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backArrow}>‹</Text>
          </PressableScale>

          <View style={styles.headerTitles}>
            <Text style={styles.brand}>Elevate</Text>
            <Text style={styles.englishHeading}>Choose a topic</Text>
          </View>
        </View>

        <View style={styles.intro}>
          <Text style={styles.title}>Chọn chủ đề</Text>
          <Text style={styles.description}>
            Chọn một tình huống để luyện nói trong 15 phút hôm nay.
          </Text>
        </View>

        <ScrollView
          style={styles.topicList}
          contentContainerStyle={styles.topicListContent}
          showsVerticalScrollIndicator={false}>
          {TOPICS.map((topic, index) => {
            const isSelected = topic.id === selectedTopicId;

            return (
              <PressableScale
                key={topic.id}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => setSelectedTopicId(topic.id)}
                style={[styles.topicCard, isSelected && styles.topicCardSelected]}>
                <Text style={[styles.topicNumber, isSelected && styles.selectedTopicText]}>{String(index + 1).padStart(2, '0')}</Text>
                <View style={styles.topicCopy}>
                  <Text style={[styles.topicVietnamese, isSelected && styles.selectedTopicText]}>{topic.vi}</Text>
                  <Text style={[styles.topicEnglish, isSelected && styles.selectedTopicText]}>{topic.en}</Text>
                </View>
                <Text style={[styles.topicChevron, isSelected && styles.selectedTopicText]}>{isSelected ? '✓' : '›'}</Text>
              </PressableScale>
            );
          })}
        </ScrollView>

        <View style={styles.footer}>
          <Text style={styles.selectionHint}>
            {selectedTopic ? `Đã chọn: ${selectedTopic.vi}` : 'Chọn một chủ đề để tiếp tục'}
          </Text>
          <PressableScale
            accessibilityRole="button"
            disabled={!selectedTopic}
            onPress={handleContinue}
            style={[styles.continueButton, !selectedTopic && styles.continueButtonDisabled]}>
            <Text style={[styles.continueButtonText, !selectedTopic && styles.disabledText]}>Bắt đầu luyện nói</Text>
            <Text style={[styles.continueArrow, !selectedTopic && styles.disabledText]}>→</Text>
          </PressableScale>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: COLORS.background,
    flex: 1,
  },
  page: {
    alignSelf: 'center',
    flex: 1,
    maxWidth: 480,
    paddingHorizontal: 22,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    paddingTop: 10,
  },
  backButton: {
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderColor: '#344578',
    borderRadius: 15,
    borderWidth: 1,
    height: 46,
    justifyContent: 'center',
    width: 46,
  },
  backArrow: {
    color: COLORS.white,
    fontFamily: 'serif',
    fontSize: 38,
    lineHeight: 42,
  },
  headerTitles: {
    alignItems: 'flex-start',
  },
  brand: {
    color: COLORS.white,
    fontFamily: 'serif',
    fontSize: 28,
    fontStyle: 'italic',
    letterSpacing: -2,
  },
  englishHeading: {
    color: COLORS.mutedWhite,
    fontSize: 12,
    letterSpacing: 0.5,
    marginTop: 1,
  },
  intro: {
    marginBottom: 18,
    marginTop: 26,
  },
  title: {
    color: COLORS.white,
    fontFamily: 'serif',
    fontSize: 25,
    fontWeight: '700',
  },
  description: {
    color: COLORS.mutedWhite,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 5,
  },
  topicList: {
    flex: 1,
  },
  topicListContent: {
    gap: 10,
    paddingBottom: 20,
    paddingTop: 2,
  },
  topicCard: {
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderColor: '#344578',
    borderRadius: 19,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 72,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  topicCardSelected: {
    backgroundColor: COLORS.cardSelected,
    borderColor: COLORS.cardSelected,
  },
  selectedTopicText: {
    color: COLORS.navyText,
  },
  topicNumber: {
    color: COLORS.mutedWhite,
    fontSize: 12,
    fontWeight: '700',
    marginRight: 13,
    opacity: 0.7,
  },
  topicCopy: {
    flex: 1,
  },
  topicVietnamese: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
  topicEnglish: {
    color: COLORS.mutedWhite,
    fontSize: 12,
    marginTop: 2,
    opacity: 0.78,
  },
  topicChevron: {
    color: COLORS.secondary,
    fontSize: 26,
    lineHeight: 28,
    marginLeft: 8,
  },
  footer: {
    backgroundColor: COLORS.background,
    borderTopColor: '#FFFFFF14',
    borderTopWidth: 1,
    paddingBottom: 12,
    paddingTop: 14,
  },
  selectionHint: {
    color: COLORS.mutedWhite,
    fontSize: 12,
    marginBottom: 8,
    minHeight: 16,
  },
  continueButton: {
    alignItems: 'center',
    backgroundColor: COLORS.cardSelected,
    borderRadius: 17,
    flexDirection: 'row',
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: 20,
    shadowColor: '#8ABF26',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 3,
  },
  continueButtonDisabled: {
    opacity: 0.48,
  },
  disabledText: {
    color: COLORS.navyText,
  },
  continueButtonPressed: {
    opacity: 0.82,
  },
  continueButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
  continueArrow: {
    color: COLORS.white,
    fontSize: 22,
    marginLeft: 10,
  },
});
