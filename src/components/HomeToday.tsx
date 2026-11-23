import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import { getPracticeSessions } from '../services/practice-history';
import { getLearningProgress } from '../services/learning-api';
import ui from '../i18n/home.vi.json';
import { palette } from './PageFrame';


const circumference = 2 * Math.PI * 25;

function ProgressRing({ minutes, goal }: { minutes: number | null; goal: number }) {
  const [fraction] = useState(() => new Animated.Value(0));
  const [fill, setFill] = useState(0);
  useEffect(() => {
    const listener = fraction.addListener(({ value }) => setFill(value));
    let active = true;
    const target = Math.min((minutes ?? 0) / goal, 1);
    const update = (reduce: boolean) => {
      if (!active) return;
      fraction.stopAnimation();
      if (reduce) fraction.setValue(target);
      else Animated.timing(fraction, { toValue: target, duration: 550, useNativeDriver: false }).start();
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(update).catch(() => update(true));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => { active = false; subscription.remove(); fraction.stopAnimation(); fraction.removeListener(listener); };
  }, [minutes, goal, fraction]);
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={minutes === null ? ui.pending : ui.ringLabel.replace('{minutes}', String(minutes)).replace('{goal}', String(goal))} style={s.ring}>
    <Svg width={58} height={58} viewBox="0 0 58 58"><Circle cx={29} cy={29} r={25} fill="none" stroke="#455575" strokeWidth={5}/>
      <Circle cx={29} cy={29} r={25} transform="rotate(-90 29 29)" fill="none" stroke={palette.green} strokeWidth={5}
        strokeLinecap="round" strokeDasharray={[circumference,circumference]} strokeDashoffset={circumference * (1 - fill)}/></Svg>
    <Text style={s.value}>{minutes ?? '–'}</Text>
  </View>;
}

export function HomeToday({ owner, name, goal }: { owner: string | null; name?: string; goal: number }) {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [days, setDays] = useState<number | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    void getPracticeSessions().then(sessions => {
      const today = new Date().toDateString();
      const total = sessions.reduce((sum, item) => new Date(item.createdAt).toDateString() === today ? sum + item.durationSeconds : sum, 0);
      if (active) setMinutes(Math.floor(total / 60));
    }).catch(() => { if (active) setMinutes(null); });
    if (owner) void getLearningProgress().then(data => { if (active) setDays(data.streak_days); }).catch(() => { if (active) setDays(null); });
    return () => { active = false; };
  }, [owner]));
  return <View style={s.hero}>
    <Text style={s.kicker}>{ui.today}</Text>
    <View style={s.row}><Text accessibilityRole="header" style={s.title}>{name ? ui.greet.replace('{name}', name) : ui.guest}{'\n'}{ui.invite}</Text>
      <Image accessible={false} source={require('@/assets/images/elevate-mascot.png')} contentFit="contain" style={s.mascot}/></View>
    <View style={s.stats}><ProgressRing minutes={minutes} goal={goal}/><View style={s.details}><Text style={s.caption}>{ui.goal}</Text>
      <Text style={s.amount}>{minutes === null ? ui.pending : ui.amount.replace('{minutes}',String(minutes)).replace('{goal}',String(goal))}</Text></View>
      {days !== null && days > 0 && <Text style={s.streak}>{ui.streak.replace('{days}',String(days))}</Text>}</View>
  </View>;
}

const s = StyleSheet.create({
  hero:{backgroundColor:'#203159',borderColor:'#3A4C70',borderWidth:1,borderRadius:24,padding:20,gap:8},
  kicker:{fontSize:12,color:'#D2E5B0',fontWeight:'800',letterSpacing:1.4},
  row:{flexDirection:'row',alignItems:'center',gap:8},
  title:{fontSize:28,lineHeight:34,fontWeight:'700',letterSpacing:-0.8,color:palette.white,flex:1},
  mascot:{width:'28%',maxWidth:134,height:108},
  stats:{borderTopWidth:1,borderTopColor:'#415174',paddingTop:12,flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:12},
  ring:{width:58,height:58,justifyContent:'center',alignItems:'center'},
  value:{position:'absolute',fontSize:19,fontWeight:'700',color:palette.white},
  details:{flexGrow:1,gap:2},caption:{fontSize:13,color:palette.muted},amount:{fontSize:17,fontWeight:'700',color:palette.white},
  streak:{fontSize:13,color:'#D2E5B0',fontWeight:'600'},
});
