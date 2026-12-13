import { analyzeSpeakingAudio, getTopicVocabulary, processTextVoiceTurn, translateAiSpeech } from '../backend-ai';
import { getSessionCacheScope, requestApi } from '../bff-auth';

jest.mock('../bff-auth', () => ({ getSessionCacheScope: jest.fn(), requestApi: jest.fn() }));
const request = jest.mocked(requestApi);
const session = jest.mocked(getSessionCacheScope);
const definition = { definition: 'move', example: 'I walk.' };
const vocabulary = {
  level: 'A2', verbs: [{ ...definition, word: 'walk' }],
  phrase: { ...definition, phrase: 'walk home', sourceUrl: 'https://example.org/' },
};
let scope = 0;
beforeEach(() => {
  request.mockReset();
  session.mockResolvedValue(++scope);
});

test('coalesces identical requests and expires only after five minutes', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(100);
  try {
    request.mockResolvedValue(vocabulary);
    await Promise.all([getTopicVocabulary('Trip', 'A'), getTopicVocabulary('Trip', 'A')]);
    await getTopicVocabulary('Trip', 'A');
    expect(request).toHaveBeenCalledTimes(1);
    await getTopicVocabulary('Trip', 'B');
    await getTopicVocabulary('Food', 'A');
    expect(request).toHaveBeenCalledTimes(3);
    clock.mockReturnValue(300100);
    await getTopicVocabulary('Trip', 'A');
    expect(request).toHaveBeenCalledTimes(4);
  } finally {
    clock.mockRestore();
  }
});

test('does not reuse a cached result across sessions or after logout', async () => {
  request.mockResolvedValue(vocabulary);
  await getTopicVocabulary('Trip', 'A');
  session.mockResolvedValue(++scope);
  await getTopicVocabulary('Trip', 'A');
  session.mockResolvedValue(null);
  await getTopicVocabulary('Trip', 'A');
  await getTopicVocabulary('Trip', 'A');
  expect(request).toHaveBeenCalledTimes(4);
});

test('rejects invalid nested vocabulary data and allows retry', async () => {
  request.mockResolvedValueOnce({ ...vocabulary, verbs: [{ ...definition, word: 7 }] })
    .mockResolvedValueOnce(vocabulary);
  await expect(getTopicVocabulary('Trip', 'A')).rejects.toMatchObject({ kind: 'invalid-response' });
  await expect(getTopicVocabulary('Trip', 'A')).resolves.toEqual(vocabulary);
});

test('validates analysis, translation and conversation before returning to the screen', async () => {
  request.mockResolvedValueOnce({ transcribed_text: 'hello', words_analysis: [null] });
  await expect(analyzeSpeakingAudio('file:///audio.m4a', '')).rejects.toMatchObject({ kind: 'invalid-response' });
  request.mockResolvedValueOnce({ translation: 3 });
  await expect(translateAiSpeech('hello')).rejects.toMatchObject({ kind: 'invalid-response' });
  const turn = { transcript: 'hello', translation: '', feedback: '', reply: 'Hi!', suggestions: ['Hello!'] };
  request.mockResolvedValueOnce({ ...turn, suggestions: [42] }).mockResolvedValueOnce(turn);
  await expect(processTextVoiceTurn('hello', 'Trip')).rejects.toMatchObject({ kind: 'invalid-response' });
  await expect(processTextVoiceTurn('hello', 'Trip')).resolves.toMatchObject({ ...turn, hasAudio: false });
});
