import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { PendingChangesNotice } from '../components/PendingChangesNotice';
import { PageFrame, pageStyles, palette } from '../components/PageFrame';
import { DeckButton, ReviewDeck } from '../components/ReviewDeck';
import { getCurrentAuthUserId } from '../services/bff-auth';
import { getReviewCards, markReviewCardDone } from '../services/practice-history';
import { getSavedVocabulary, markVocabularyKnown } from '../services/learning-api';
import { buildDeck, loadCardProgress, sampleDeck, saveCardProgress, type Flashcard, type Progress, type Rating } from '../services/flashcards';

export default function ReviewScreen() {
  const [deck, setDeck] = useState<Flashcard[]>([]);
  const [progress, setProgress] = useState<Progress>({});
  const [preview, setPreview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const owner = useRef<string | null>(null);
  const generation = useRef(0);
  const writes = useRef(Promise.resolve());

  const refresh = useCallback(() => {
    const visit = ++generation.current;
    setLoading(true);
    setError('');
    setPreview(false);
    async function load() {
      const id = await getCurrentAuthUserId();
      await writes.current;
      const [words, cards, saved] = await Promise.all([getSavedVocabulary(), getReviewCards(), loadCardProgress(id)]);
      if (visit !== generation.current || id !== await getCurrentAuthUserId()) return;
      owner.current = id;
      setDeck(buildDeck(words, cards));
      setProgress(saved);
    }
    void load().catch(() => {
      if (visit === generation.current) { setDeck([]); setError('Chưa tải được nội dung ôn tập.'); }
    }).finally(() => { if (visit === generation.current) setLoading(false); });
  }, []);
  useFocusEffect(useCallback(() => {
    refresh();
    return () => { generation.current++; };
  }, [refresh]));

  function change(card: Flashcard, rating?: Rating) {
    const update = { seen: true, ...(rating ? { rating } : {}) };
    if (preview) {
      setProgress(current => ({ ...current, [card.key]: { ...current[card.key], ...update } }));
      return;
    }
    const id = owner.current;
    const visit = generation.current;
    writes.current = writes.current.then(async () => {
      if (id !== await getCurrentAuthUserId()) return;
      if (card.review && !card.review.reviewed) await markReviewCardDone(card.review);
      if (rating === 'known' && card.vocabulary) await markVocabularyKnown(card.vocabulary.user_vocabulary_id);
      await saveCardProgress(id, card.key, update);
      if (visit === generation.current) {
        setError('');
        setProgress(current => ({ ...current, [card.key]: { ...current[card.key], ...update } }));
      }
    }).catch(() => { if (visit === generation.current) setError('Không lưu được tiến độ ôn tập. Hãy thử lại.'); });
  }

  const active = preview ? sampleDeck : deck;
  const completed = active.length > 0 && active.every(card => card.seen || progress[card.key]?.seen);
  return <PageFrame maxWidth={680} title="Ôn tập thông minh" subtitle="Bài luyện từ các buổi hội thoại">
    <PendingChangesNotice />
    <Text style={pageStyles.heading}>Ôn lại điều bạn vừa học</Text>
    <Text style={pageStyles.paragraph}>Elevate gom các nhận xét và câu gợi ý từ AI thành thẻ luyện tập cá nhân.</Text>
    {error ? <View accessibilityRole="alert" style={pageStyles.card}><Text style={pageStyles.bodyText}>{error}</Text><DeckButton label="Thử lại" onPress={refresh} /></View> : null}
    {loading ? <View style={pageStyles.card}><ActivityIndicator color={palette.green} /><Text style={pageStyles.secondaryText}>Đang chọn nội dung cần ôn…</Text></View> :
      active.length ? <>
        {preview && <Text style={pageStyles.cardTitle}>BỘ THẺ MẪU</Text>}
        <ReviewDeck deck={active} progress={progress} onChange={change} />
        {completed && <View style={[pageStyles.card, { marginTop: 18 }]}><Text style={pageStyles.cardTitle}>BẠN ĐÃ ÔN XONG 🎉</Text>
          <Text style={pageStyles.paragraph}>Những câu quan trọng đã được xem lại. Luyện thêm chủ đề mới để tạo bài ôn tiếp theo nhé.</Text>
          <DeckButton label="Luyện chủ đề mới" onPress={() => router.push('/TrangChonChuDe')} /></View>}
      </> : !error && <View style={[pageStyles.card, { gap: 10 }]}><Text style={pageStyles.cardTitle}>CHƯA CÓ THẺ ÔN TẬP</Text>
        <Text style={pageStyles.bodyText}>Sau buổi nói đầu tiên, các gợi ý câu trả lời và nhận xét của AI sẽ được chuyển thành bài ôn ở đây.</Text>
        <Text style={pageStyles.secondaryText}>Lưu từ và cụm từ ở màn hình Từ mới sau buổi học để ôn lại tại đây.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><DeckButton primary label="Bắt đầu luyện nói" onPress={() => router.push('/TrangChonChuDe')} />
          <DeckButton label="Thử bộ thẻ mẫu" onPress={() => setPreview(true)} /></View></View>}
  </PageFrame>;
}
