import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const COLORS = { background: '#111A3E', white: '#F8FAFF', muted: '#B8C2DF', surface: '#1A2753' };

export function PageFrame({ title, subtitle, children, scroll = true, maxWidth = 480 }: {
  maxWidth?: number;
  title: string;
  subtitle?: string;
  children: ReactNode;
  scroll?: boolean;
}) {
  const body = scroll ? (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>{children}</ScrollView>
  ) : <View style={styles.content}>{children}</View>;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={[styles.page, { maxWidth }]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => router.back()} style={({ pressed }) => [styles.back, pressed && styles.backPressed]}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={styles.brand}>Elevate</Text>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
        </View>
        {body}
      </View>
    </SafeAreaView>
  );
}

export const palette = { background: '#111A3E', surface: '#1A2753', surfaceRaised: '#202F60', border: '#344578', green: '#B4E66B', greenDark: '#8ABF26', white: '#F8FAFF', muted: '#B8C2DF', ink: '#17234E', red: '#EA5364' };
export const pageStyles = StyleSheet.create({
  heading: { color: palette.white, fontFamily: 'serif', fontSize: 25, fontWeight: '700', marginBottom: 8 },
  paragraph: { color: palette.muted, fontSize: 14, lineHeight: 22, marginBottom: 18 },
  card: { backgroundColor: palette.surface, borderColor: palette.border, borderRadius: 20, borderWidth: 1, marginBottom: 14, padding: 18 },
  cardTitle: { color: palette.green, fontSize: 13, fontWeight: '800', letterSpacing: 0.4, marginBottom: 7 },
  bodyText: { color: palette.white, fontSize: 15, lineHeight: 22 },
  secondaryText: { color: palette.muted, fontSize: 13, lineHeight: 20, marginTop: 6 },
  action: { alignItems: 'center', backgroundColor: palette.greenDark, borderRadius: 16, justifyContent: 'center', marginTop: 8, minHeight: 52, paddingHorizontal: 18 },
  actionText: { color: palette.white, fontSize: 15, fontWeight: '700' },
});

const styles = StyleSheet.create({
  safeArea: { backgroundColor: COLORS.background, flex: 1 },
  page: { alignSelf: 'center', flex: 1, maxWidth: 480, paddingHorizontal: 20, width: '100%' },
  header: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingBottom: 20, paddingTop: 8 },
  back: { alignItems: 'center', backgroundColor: COLORS.surface, borderColor: '#FFFFFF18', borderRadius: 15, borderWidth: 1, height: 46, justifyContent: 'center', width: 46 },
  backPressed: { opacity: 0.75, transform: [{ scale: 0.96 }] },
  backText: { color: COLORS.white, fontFamily: 'serif', fontSize: 38, lineHeight: 42 },
  headerCopy: { flex: 1 },
  brand: { color: COLORS.white, fontFamily: 'serif', fontSize: 27, fontStyle: 'italic', letterSpacing: -2 },
  title: { color: COLORS.white, fontFamily: 'serif', fontSize: 17, marginTop: 1 },
  subtitle: { color: COLORS.muted, fontSize: 12, marginTop: 3 },
  content: { flexGrow: 1, paddingBottom: 28, paddingTop: 4 },
});
