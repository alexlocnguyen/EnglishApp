import { PendingChangesNotice } from '../components/PendingChangesNotice';
import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { PageFrame, pageStyles, palette } from '../components/PageFrame';
import { loadReminderSettings, updateReminderSettings } from '../services/learning-api';
import { loadSpeechVoicePreference, saveSpeechVoicePreference, type SpeechVoicePreference } from '../services/speech-voice-preference';

function SettingRow({ title, description, value, onChange }: { title: string; description: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={[pageStyles.card, { alignItems: 'center', flexDirection: 'row', gap: 12 }]}>
      <View style={{ flex: 1 }}>
        <Text style={pageStyles.bodyText}>{title}</Text>
        <Text style={pageStyles.secondaryText}>{description}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ false: '#59617A', true: palette.greenDark }} thumbColor={value ? palette.green : '#D9DEEC'} />
    </View>
  );
}

function VoiceOption({
  title,
  description,
  selected,
  onPress,
}: {
  title: string;
  description: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.voiceOption, selected && styles.voiceOptionSelected, pressed && styles.voiceOptionPressed]}>
      <View style={[styles.radioOuter, selected && styles.radioOuterSelected]}>
        {selected ? <View style={styles.radioInner} /> : null}
      </View>
      <View style={styles.voiceCopy}>
        <Text style={pageStyles.bodyText}>{title}</Text>
        <Text style={pageStyles.secondaryText}>{description}</Text>
      </View>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const [translation, setTranslation] = useState(true);
  const [reminders, setReminders] = useState(false);
  const [slowSpeech, setSlowSpeech] = useState(true);
  const [reminderMessage, setReminderMessage] = useState('');
  const [speechVoice, setSpeechVoice] = useState<SpeechVoicePreference>('kokoro');
  const [voiceMessage, setVoiceMessage] = useState('');

  useEffect(() => {
    void loadReminderSettings().then((value) => setReminders(value.enabled));
    void loadSpeechVoicePreference().then(setSpeechVoice);
  }, []);

  async function changeSpeechVoice(value: SpeechVoicePreference) {
    setVoiceMessage('');
    try {
      await saveSpeechVoicePreference(value);
      setSpeechVoice(value);
      setVoiceMessage(value === 'kokoro' ? 'Đã chọn giọng Kokoro.' : 'Đã chọn giọng đọc có sẵn trên thiết bị.');
    } catch {
      setVoiceMessage('Chưa lưu được lựa chọn giọng đọc. Hãy thử lại.');
    }
  }

  async function changeReminders(value: boolean) {
    setReminderMessage('');
    try {
      const result = await updateReminderSettings({ enabled: value, local_time: '19:00', weekdays: [0, 1, 2, 3, 4, 5, 6] });
      setReminders(value);
      setReminderMessage(value
        ? (result.scheduled ? 'Đã đặt nhắc học hằng ngày lúc 19:00 trên thiết bị.' : 'Thiết bị này chưa hỗ trợ đặt thông báo cục bộ.')
        : 'Đã tắt nhắc học.');
    } catch (error) {
      setReminderMessage(error instanceof Error && error.message === 'NOTIFICATION_PERMISSION_DENIED'
        ? 'Bạn chưa cấp quyền thông báo. Hãy bật quyền trong cài đặt thiết bị rồi thử lại.'
        : 'Chưa lưu được cài đặt nhắc học. Hãy thử lại.');
    }
  }

  return (
    <PageFrame title="Cài đặt" subtitle="Điều chỉnh trải nghiệm luyện nói">
      <PendingChangesNotice />
      <Text style={pageStyles.heading}>Tùy chọn luyện tập</Text>
      <Text style={pageStyles.paragraph}>Cài đặt nhắc học được lưu trên thiết bị và đồng bộ với tài khoản khi backend sẵn sàng.</Text>
      <Text style={styles.sectionTitle}>Giọng đọc</Text>
      <Text style={styles.sectionDescription}>Chọn giọng đọc cho câu mẫu và phản hồi bằng tiếng Anh.</Text>
      <View accessibilityRole="radiogroup" style={styles.voiceGroup}>
        <VoiceOption
          title="Kokoro"
          description="Giọng AI tự nhiên, cần kết nối backend."
          selected={speechVoice === 'kokoro'}
          onPress={() => void changeSpeechVoice('kokoro')}
        />
        <VoiceOption
          title="Giọng hệ thống"
          description="Dùng giọng tiếng Anh đã cài trên thiết bị."
          selected={speechVoice === 'device'}
          onPress={() => void changeSpeechVoice('device')}
        />
      </View>
      {voiceMessage ? <Text accessibilityLiveRegion="polite" style={styles.preferenceMessage}>{voiceMessage}</Text> : null}
      <SettingRow title="Dịch song ngữ" description="Hiện nghĩa tiếng Việt dưới câu tiếng Anh" value={translation} onChange={setTranslation} />
      <SettingRow title="Đọc chậm câu mẫu" description="Giúp bạn nghe rõ từng từ" value={slowSpeech} onChange={setSlowSpeech} />
      <SettingRow title="Nhắc luyện tập hằng ngày" description="Nhắc bạn dành 15 phút luyện nói lúc 19:00" value={reminders} onChange={(value) => void changeReminders(value)} />
      {reminderMessage ? <Text accessibilityRole="alert" style={[pageStyles.secondaryText, { marginHorizontal: 4 }]}>{reminderMessage}</Text> : null}
      <View style={pageStyles.card}>
        <Text style={pageStyles.cardTitle}>TRÌNH ĐỘ HIỆN TẠI</Text>
        <Text style={pageStyles.bodyText}>A2 · Sơ cấp</Text>
        <Text style={pageStyles.secondaryText}>Nội dung sẽ ưu tiên câu ngắn và tình huống giao tiếp quen thuộc.</Text>
      </View>
    </PageFrame>
  );
}

const styles = {
  sectionTitle: { color: palette.white, fontSize: 16, fontWeight: '700' as const, marginBottom: 4, marginTop: 2 },
  sectionDescription: { color: palette.muted, fontSize: 13, lineHeight: 19, marginBottom: 10 },
  voiceGroup: { gap: 8, marginBottom: 4 },
  voiceOption: { alignItems: 'center' as const, backgroundColor: palette.surface, borderColor: palette.border, borderRadius: 18, borderWidth: 1, flexDirection: 'row' as const, gap: 12, minHeight: 76, paddingHorizontal: 16, paddingVertical: 13 },
  voiceOptionSelected: { backgroundColor: '#B4E66B12', borderColor: palette.green },
  voiceOptionPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  radioOuter: { alignItems: 'center' as const, borderColor: palette.muted, borderRadius: 10, borderWidth: 1.5, height: 20, justifyContent: 'center' as const, width: 20 },
  radioOuterSelected: { borderColor: palette.green },
  radioInner: { backgroundColor: palette.green, borderRadius: 5, height: 10, width: 10 },
  voiceCopy: { flex: 1 },
  preferenceMessage: { color: palette.green, fontSize: 12, marginBottom: 9, marginHorizontal: 4 },
};

