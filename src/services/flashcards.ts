import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SavedVocabulary } from './learning-api';
import type { ReviewCard } from './practice-history';

export type Rating = 'known' | 'again';
export type CardProgress = { seen: boolean; rating?: Rating };
export type Progress = Record<string, CardProgress>;
export type Flashcard = {
  key: string;
  category: string;
  front: string;
  back: string;
  example?: string;
  topic?: string;
  seen: boolean;
  known?: boolean;
  vocabulary?: SavedVocabulary;
  review?: ReviewCard;
};

export function buildDeck(words: SavedVocabulary[], reviews: ReviewCard[]): Flashcard[] {
  return [
    ...words.map(word => ({
      key: JSON.stringify(['word', word.word.trim().normalize().toLowerCase()]),
      category: /\s/.test(word.word.trim()) ? 'CỤM TỪ' : 'TỪ VỰNG',
      front: word.word, back: word.definition, example: word.example,
      seen: word.status === 'known', known: word.status === 'known', vocabulary: word,
    })),
    ...reviews.map(card => ({
      key: JSON.stringify([card.kind, card.sessionId, card.title.trim().normalize().toLowerCase()]),
      category: card.kind === 'phrase' ? 'CÂU GỢI Ý' : 'ĐIỂM CẦN CẢI THIỆN',
      front: card.kind === 'phrase' ? card.title.replace(/\s+\S+[.!?]?$/, ' …') : card.prompt,
      back: card.answer, topic: card.topic, seen: card.reviewed, review: card,
    })),
  ];
}

const progressKey = (owner: string | null) => 'elevate.flashcards.v1.' + (owner ? 'user/' + encodeURIComponent(owner) : 'guest');
let writing = Promise.resolve();

export async function loadCardProgress(owner: string | null): Promise<Progress> {
  await writing;
  return JSON.parse(await AsyncStorage.getItem(progressKey(owner)) ?? '{}');
}

export function saveCardProgress(owner: string | null, key: string, progress: CardProgress) {
  const task = writing.then(async () => {
    const storage = progressKey(owner);
    const saved: Progress = JSON.parse(await AsyncStorage.getItem(storage) ?? '{}');
    await AsyncStorage.setItem(storage, JSON.stringify({ ...saved, [key]: { ...saved[key], ...progress } }));
  });
  writing = task.catch(() => undefined);
  return task;
}

export const sampleDeck: Flashcard[] = [
  { key: 'demo:available', category: 'CỤM TỪ', front: 'Are you available…?', back: 'Bạn có rảnh…?', example: 'Are you available tomorrow afternoon?', seen: false },
  { key: 'demo:experience', category: 'TỪ VỰNG', front: 'experience', back: 'kinh nghiệm', example: 'I have experience in customer support.', seen: false },
  { key: 'demo:intro', category: 'CÂU GỢI Ý', front: 'Let me introduce myself.', back: 'Để tôi giới thiệu đôi chút về bản thân.', topic: 'Giới thiệu bản thân', seen: false },
  { key: 'demo:work', category: 'CỤM TỪ', front: 'I work as…', back: 'Tôi làm nghề…', example: 'I work as a customer support specialist.', seen: false },
];
