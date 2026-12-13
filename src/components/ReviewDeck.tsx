import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { CardProgress, Flashcard, Rating } from '../services/flashcards';

const lime = '#a3e635', ink = '#111a39', muted = '#c1cce1';
const useNativeDriver = Platform.OS !== 'web';

function useMotion(target: number, reduced: boolean, native = true) {
  const [value] = useState(() => new Animated.Value(target));
  useEffect(() => {
    if (reduced) { value.setValue(target); return; }
    const animation = Animated.timing(value, { toValue: target, duration: 320, easing: Easing.inOut(Easing.cubic), useNativeDriver: native && useNativeDriver });
    animation.start();
    return () => animation.stop();
  }, [native, reduced, target, value]);
  return value;
}

export function DeckButton({ label, onPress, primary, disabled, selected, expanded, marker }: {
  marker?: React.ReactNode;
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean; selected?: boolean; expanded?: boolean;
}) {
  const [hover, setHover] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected, expanded }} disabled={disabled}
    onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)} onPress={onPress}
    style={({ pressed }) => [s.button, primary && s.primary, (hover || selected) && s.highlight, pressed && s.pressed, disabled && s.disabled]}>
    {marker}<Text style={[s.buttonText, primary && s.primaryText]}>{label}</Text>
  </Pressable>;
}

function FlipCard({ item, progress, reduced, onRate, onSeen, onStep }: {
  item: Flashcard; progress: CardProgress; reduced: boolean; onRate: (rating: Rating) => void; onSeen: () => void; onStep: (step: number) => void;
}) {
  const [back, setBack] = useState(false);
  const [focus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);
  const angle = useMotion(back ? 1 : 0, reduced);
  const known = useMotion(progress.rating === 'known' ? 1 : 0, reduced);
  const again = useMotion(progress.rating === 'again' ? 1 : 0, reduced);
  function marker(symbol: string, value: Animated.Value, color: string) {
    return <Animated.Text accessible={false} style={{ color, opacity: value,
      transform: [{ scale: value.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.75, 1.14, 1] }) }] }}>{symbol}</Animated.Text>;
  }
  useEffect(() => {
    if (!focus || Platform.OS !== 'web') return;
    const handle = (event: KeyboardEvent) => {
      if (document.activeElement?.id !== 'review-flip' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) { if (!back) onSeen(); setBack(!back); }
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        onStep(event.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    document.addEventListener('keydown', handle, true);
    return () => document.removeEventListener('keydown', handle, true);
  }, [back, focus, onSeen, onStep]);
  return <View>
    <Pressable nativeID="review-flip" accessibilityRole="button"
      accessibilityLabel={[item.category, back ? [item.back, item.example].filter(Boolean).join('. ') : item.front, back ? 'Lật lại mặt trước' : 'Lật thẻ'].join('. ')}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
      onPress={() => { if (!back) onSeen(); setBack(!back); }}
      style={({ pressed }) => [s.stack, (focus || hover) && s.focus, pressed && s.pressed]}>
      {[false, true].map(reverse => {
        const hidden = reverse !== back;
        const rotateY = angle.interpolate({ inputRange: [0, 1], outputRange: reverse ? ['-180deg', '0deg'] : ['0deg', '180deg'] });
        return <Animated.View key={String(reverse)} pointerEvents="none" accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
          style={[s.face, reverse && s.reverse, hidden && s.overlay, reduced ? { opacity: hidden ? 0 : 1 } : { transform: [{ perspective: 1050 }, { rotateY }] }]}>
          <View style={s.orbit} /><View style={[s.orbit, s.innerOrbit]} />
          <View style={s.row}>
            <Text style={s.badge}>{item.category}</Text>
            <Text style={s.status}>{progress.rating === 'again' ? '↻ Cần ôn lại' : progress.rating === 'known' ? '✓ Đã nắm vững' : progress.seen ? '✓ Đã xem' : 'Chưa xem'}</Text>
          </View>
          <View style={s.cardBody}>
            {item.topic && <Text style={s.topic}>{item.topic}</Text>}
            <Text style={reverse ? s.answer : s.term}>{reverse ? (item.back || 'Chưa có nghĩa cho từ này.') : item.front}</Text>
            {reverse && item.example ? <Text style={s.example}>“{item.example}”</Text> : null}
          </View>
          <View style={s.cardFoot}><Text style={s.flip}>↻　{reverse ? 'Lật lại mặt trước' : 'Lật thẻ'}</Text><Text style={s.side}>{reverse ? 'Mặt sau' : 'Mặt trước'}</Text></View>
        </Animated.View>;
      })}
    </Pressable>
    {back && <View style={s.rating}><DeckButton label="Cần ôn lại" marker={marker('↻', again, lime)} selected={progress.rating === 'again'} onPress={() => onRate('again')} />
      <DeckButton primary={progress.rating !== 'known'} label="Đã nắm vững" marker={marker('✓', known, lime)} selected={progress.rating === 'known'} onPress={() => onRate('known')} /></View>}
  </View>;
}

function Hint({ item, reduced, onSeen, onRate, rated }: { item: Flashcard; reduced: boolean; onSeen: () => void; onRate: () => void; rated: boolean }) {
  const [open, setOpen] = useState(false);
  const reveal = useMotion(open ? 1 : 0, reduced, false);
  const [height, setHeight] = useState(0);
  const word = item.category === 'TỪ VỰNG' || item.category === 'CỤM TỪ';
  const intro = /giới thiệu|introduc/i.test(item.topic ?? '');
  return <View style={s.hint}>
    <Text style={s.kicker}>CÂU GỢI Ý · {(item.topic || 'Từ vựng của tôi').toUpperCase()}</Text>
    <Text style={s.copy}>Hãy thử nói câu này trong một tình huống tương tự:</Text>
    <Animated.View accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} style={{ overflow: 'hidden', opacity: reveal, height: Animated.multiply(reveal, height) }}>
      <View style={s.hintInner} onLayout={e => setHeight(e.nativeEvent.layout.height)}>
        {item.review && <Text style={s.example}>{item.review.answer}</Text>}
        {word && item.example ? <Text style={s.example}>{item.example}</Text> : null}
        <Text style={s.sample}>{word ? `How would you use “${item.front}” in a sentence?` : intro ? 'I’m Linh. I work in customer support.' : 'Could you tell me a little more about that?'}</Text>
        <Text style={s.copy}>{word ? `Bạn sẽ dùng “${item.front}” trong một câu như thế nào?` : intro ? 'Mình là Linh. Mình làm trong bộ phận hỗ trợ khách hàng.' : 'Bạn có thể nói thêm một chút về điều đó không?'}</Text>
        <Text style={s.tip}>{intro ? 'Thử thay tên và công việc bằng thông tin của bạn, rồi nói lại mà không nhìn thẻ.' : 'Thử nối câu trả lời của bạn với một câu hỏi ngắn để tiếp tục hội thoại.'}</Text>
      </View>
    </Animated.View>
    <View style={s.actions}><DeckButton primary expanded={open} label={open ? 'Ẩn gợi ý' : 'Xem gợi ý'} onPress={() => { if (!open) onSeen(); setOpen(!open); }} />
      {open && <DeckButton selected={rated} label={rated ? '✓ Đã ôn xong' : 'Đánh dấu đã ôn xong'} onPress={onRate} />}</View>
  </View>;
}

type Props = { deck: Flashcard[]; progress: Record<string, CardProgress>; onChange: (card: Flashcard, rating?: Rating) => void };
export function ReviewDeck({ deck, progress, onChange }: Props) {
  const [position, setPosition] = useState(0);
  const index = Math.min(position, deck.length - 1);
  const item = deck[index];
  const reduced = useReducedMotion();
  const dotList = useRef<FlatList<Flashcard>>(null);
  const refocus = useRef(false);
  const stateOf = (card: Flashcard): CardProgress => ({ seen: card.seen || !!progress[card.key]?.seen, rating: progress[card.key]?.rating ?? (card.known ? 'known' : undefined) });
  const done = deck.filter(card => stateOf(card).seen).length;
  const ratio = useMotion(deck.length ? done / deck.length : 0, reduced, false);
  useEffect(() => { if (index >= 0) dotList.current?.scrollToIndex({ index, viewPosition: 0.5, animated: !reduced }); }, [index, reduced]);
  useEffect(() => {
    if (refocus.current && Platform.OS === 'web') document.getElementById('review-flip')?.focus();
    refocus.current = false;
  }, [index]);
  if (!item) return null;
  const hint = item.review?.kind === 'phrase' ? item : deck.find(card => card.review?.kind === 'phrase' || card.category === 'CÂU GỢI Ý') ?? item;
  function step(direction: number) {
    const next = Math.max(0, Math.min(deck.length - 1, index + direction));
    refocus.current = next !== index;
    setPosition(next);
  }
  return <View style={s.deck}>
    <View style={s.progressBox}><View style={s.row}><Text style={s.kicker}>TIẾN ĐỘ ÔN TẬP</Text><Text accessibilityLiveRegion="polite" style={s.count}>{done} / {deck.length} thẻ đã xem</Text></View>
      <View accessibilityRole="progressbar" accessibilityLabel="Tiến độ ôn tập" accessibilityValue={{ min: 0, max: deck.length, now: done }} style={s.track}>
        <Animated.View style={[s.fill, { width: ratio.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} /></View>
    </View>
    <View style={s.row}><Text style={s.section}>{item.vocabulary || !item.topic ? 'TỪ VỰNG CỦA TÔI' : 'THẺ LUYỆN TẬP'}</Text><Text style={s.count}>Thẻ {index + 1} / {deck.length}</Text></View>
    <FlipCard key={item.key} item={item} progress={stateOf(item)} reduced={reduced} onRate={rating => onChange(item, rating)} onSeen={() => onChange(item)} onStep={step} />
    <View style={s.nav}><DeckButton label="‹  Trước" disabled={index === 0} onPress={() => step(-1)} />
      <FlatList horizontal ref={dotList} data={deck} style={s.dots} contentContainerStyle={s.dotContent} showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: 28, offset: 28 * i, index: i })} keyExtractor={card => card.key}
        renderItem={({ item: card, index: i }) => <Pressable accessibilityRole="button" accessibilityLabel={'Thẻ ' + (i + 1) + (stateOf(card).seen ? ', đã xem' : ', chưa xem')} accessibilityState={{ selected: i === index }}
          style={s.dotTarget} onPress={() => setPosition(i)}><View style={[s.dot, stateOf(card).seen && s.seenDot, i === index && s.activeDot]} /></Pressable>} />
      <DeckButton label="Tiếp theo  ›" disabled={index === deck.length - 1} onPress={() => step(1)} /></View>
    <Hint key={'hint:' + hint.key} item={hint} reduced={reduced} onSeen={() => onChange(hint)} onRate={() => onChange(hint, 'known')} rated={stateOf(hint).rating === 'known'} />
  </View>;
}

const s = StyleSheet.create({
  deck: { gap: 14 },
  progressBox: { borderWidth: 1, borderColor: '#ffffff17', backgroundColor: '#1a2547', padding: 17, borderRadius: 18, gap: 13, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  kicker: { color: lime, fontWeight: '800', fontSize: 12, letterSpacing: 1.2 },
  count: { color: muted, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  track: { height: 7, borderRadius: 8, overflow: 'hidden', backgroundColor: '#37425b' },
  fill: { height: '100%', borderRadius: 8, backgroundColor: lime },
  section: { color: '#d5deef', letterSpacing: 1.3, fontSize: 12, fontWeight: '800' },
  stack: { borderRadius: 24, borderWidth: 1, borderColor: '#566782', backgroundColor: '#28385a', boxShadow: '0px 5px 0px #334363, 0px 12px 22px rgba(5,10,27,0.24)' },
  focus: { borderColor: lime },
  face: { overflow: 'hidden', borderRadius: 23, padding: 24, minHeight: 242, justifyContent: 'space-between', gap: 18, backgroundColor: '#253659', backfaceVisibility: 'hidden' },
  reverse: { backgroundColor: '#243c46' },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  orbit: { position: 'absolute', width: 216, height: 216, borderWidth: 1, borderColor: '#ffffff13', borderRadius: 108, top: -106, right: -68 },
  innerOrbit: { width: 174, height: 174, borderRadius: 87, right: -47, top: -85 },
  badge: { color: '#d5f6a2', backgroundColor: '#34484b', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7, fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  status: { color: '#d0dbec', fontSize: 13 },
  cardBody: { gap: 8, paddingVertical: 6 },
  topic: { color: muted, fontSize: 14 },
  term: { fontFamily: 'serif', fontSize: 34, color: '#fbfcff', fontWeight: '700' },
  answer: { fontSize: 23, color: '#fbfcff', fontWeight: '600' },
  cardFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  flip: { color: '#e0f7bc', fontSize: 14, fontWeight: '700', borderColor: '#a3e63555', borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  side: { color: muted, fontSize: 12 },
  rating: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { flexDirection: 'row', gap: 4, minHeight: 44, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#ffffff26', backgroundColor: '#213051' },
  primary: { backgroundColor: lime, borderColor: lime },
  buttonText: { color: '#f5f7fc', fontSize: 14, fontWeight: '700' },
  primaryText: { color: ink },
  highlight: { borderColor: '#dbffad', boxShadow: '0px 0px 0px 1px #a3e635' },
  pressed: { transform: [{ scale: 0.99 }], opacity: 0.85 },
  disabled: { opacity: 0.5 },
  nav: { flexDirection: 'row', gap: 4, alignItems: 'center', paddingTop: 3 },
  dots: { flex: 1 }, dotContent: { flexGrow: 1, justifyContent: 'center' },
  dotTarget: { width: 28, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 5, borderWidth: 1, borderColor: '#8997b2' },
  seenDot: { backgroundColor: '#a6bf7c' }, activeDot: { width: 22, backgroundColor: lime, borderColor: lime },
  hint: { backgroundColor: '#1a2749', borderWidth: 1, borderColor: '#ffffff18', borderRadius: 18, padding: 18, gap: 8 },
  hintInner: { position: 'absolute', top: 0, left: 0, right: 0, borderLeftWidth: 2, borderLeftColor: lime, paddingLeft: 13, paddingVertical: 8, gap: 5 },
  copy: { fontSize: 15, lineHeight: 22, color: '#dce4f2' }, tip: { fontSize: 14, lineHeight: 21, color: muted, marginTop: 3 },
  sample: { color: '#eff8df', fontWeight: '700', fontSize: 17 }, example: { fontSize: 16, lineHeight: 23, color: '#e0eccf', fontStyle: 'italic' },
});
