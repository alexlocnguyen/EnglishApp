import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { HomeToday } from '../components/HomeToday';
import ui from '../i18n/home.vi.json';
import { palette } from '../components/PageFrame';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type PressableProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BookOpen, Clock, Mic, RotateCcw, Settings, ShieldCheck } from 'lucide';
import { MorphIcon } from 'morphicons/react-native';
import { LoginOnboardingFlow, type LoginProvider, type SurveyAnswers } from '@/components/LoginOnboardingFlow';

import { authService } from '@/services/auth-service';
import { getCurrentLearningUser } from '@/services/learning-api';
import type { AuthUser } from '@/services/auth-provider';

const ITEMS = [
  { title: ui.history, description: ui.historyDesc, icon: Clock, route: '/TrangLichSu' },
  { title: ui.lessons, description: ui.lessonsDesc, icon: BookOpen, route: '/TrangBaiHoc' },
  { title: ui.review, description: ui.reviewDesc, icon: RotateCcw, route: '/TrangTuVung' },
  { title: ui.settings, description: ui.settingsDesc, icon: Settings, route: '/TrangCaiDat' },
] as const;

function HomeButton({ style, ...props }: PressableProps) {
  const [focus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);
  return <Pressable {...props} accessibilityRole="button" onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
    onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)} style={state => [
      styles.target, typeof style === 'function' ? style(state) : style, hover && styles.hover, state.pressed && styles.footerPressed, focus && styles.focus,
    ]}/>;
}

export default function HomeScreen() {
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 600 || fontScale > 1.3;
  const [infoVisible, setInfoVisible] = useState(false);
  const [authFlowVisible, setAuthFlowVisible] = useState(false);
  const [profileView, setProfileView] = useState<'overview' | 'personal' | null>(null);
  const [profileAnswers, setProfileAnswers] = useState<SurveyAnswers>({});
  const [signedInUser, setSignedInUser] = useState<AuthUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let roleRequest = 0;
    const unsubscribe = authService.observeUser((user) => {
      setSignedInUser(user);
      setIsAdmin(false);
      const currentRequest = ++roleRequest;
      if (!user) return;

      void getCurrentLearningUser()
        .then((profile) => {
          if (roleRequest === currentRequest) setIsAdmin(profile.roles.includes('admin'));
        })
        .catch(() => {
          if (roleRequest === currentRequest) setIsAdmin(false);
        });
    });
    return () => {
      roleRequest += 1;
      unsubscribe();
    };
  }, []);

  function markAuthenticated(_provider: LoginProvider, answers: SurveyAnswers) {
    setProfileAnswers(answers);
  }

  function finishSignIn(provider: LoginProvider, answers: SurveyAnswers) {
    markAuthenticated(provider, answers);
    setAuthFlowVisible(false);
  }

  function finishAndStartLesson(provider: LoginProvider, answers: SurveyAnswers) {
    finishSignIn(provider, answers);
    router.push('/TrangChonChuDe');
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={styles.topBar}>
            <Text accessibilityLabel={ui.brand} style={styles.brand}>{ui.brand}</Text>
            {signedInUser ? (
              <HomeButton
                accessibilityRole="button"
                accessibilityLabel={ui.openProfile}
                onPress={() => setProfileView('overview')}
                style={({ pressed }) => [styles.avatarButton, pressed && styles.footerPressed]}>
                <Text style={styles.avatarInitial}>{(signedInUser.displayName || signedInUser.email || 'E').charAt(0).toUpperCase()}</Text>
              </HomeButton>
            ) : (
              <HomeButton
                accessibilityLabel={ui.login}
                onPress={() => setAuthFlowVisible(true)}
                style={({ pressed }) => [styles.loginButton, pressed && styles.footerPressed]}>
                <Text style={styles.loginButtonText}>{ui.login}</Text>
              </HomeButton>
            )}
          </View>

          <HomeToday key={signedInUser?.uid ?? 'guest'} compact={compact} owner={signedInUser?.uid ?? null} name={signedInUser?.displayName?.trim()} goal={parseInt(profileAnswers.dailyTime ?? '', 10) || 15} />
          <HomeButton accessibilityLabel={ui.start} onPress={() => router.push('/TrangChonChuDe')} style={styles.cta}>
            <MorphIcon icon={Mic} size={22} color={palette.ink} strokeWidth={2} />
            <Text style={styles.ctaText}>{ui.start}</Text>
          </HomeButton>
          <Text accessibilityRole="header" style={styles.section}>{ui.explore}</Text>
          <View style={compact ? styles.list : styles.grid}>{ITEMS.filter(item => item.route !== '/TrangBaiHoc' || isAdmin).map(item => <HomeButton key={item.route} accessibilityLabel={item.title} accessibilityHint={item.description}
            onPress={() => router.push(item.route)} style={[styles.tile, compact ? styles.listTile : isAdmin ? styles.halfTile : styles.columnTile]}>
            <MorphIcon icon={item.icon} size={22} color={palette.green} strokeWidth={2}/>
            <View style={compact && styles.listText}>
              <Text style={styles.tileTitle}>{item.title}</Text><Text style={styles.tileCopy}>{item.description}</Text>
            </View>
          </HomeButton>)}</View>
          <View style={styles.links}>
            <HomeButton accessibilityLabel={ui.info} style={styles.link} onPress={() => setInfoVisible(true)}><Text style={styles.linkText}>{ui.about}</Text></HomeButton>
            {isAdmin && <HomeButton accessibilityLabel={ui.admin} style={styles.link} onPress={() => router.push('/TrangQuanTri')}><MorphIcon icon={ShieldCheck} color={palette.green} size={16}/><Text style={styles.linkText}>{ui.admin}</Text></HomeButton>}
          </View>
        </View>
      </ScrollView>

      <Modal
        animationType="fade"
        onRequestClose={() => setInfoVisible(false)}
        transparent
        visible={infoVisible}>
        <View style={styles.infoOverlay}>
          <View accessibilityRole="alert" style={styles.infoCard}>
            <Text style={styles.infoTitle}>{ui.about}</Text>
            <Text style={styles.infoDescription}>
              {ui.aboutBody}
            </Text>
            <HomeButton
              accessibilityRole="button"
              onPress={() => setInfoVisible(false)}
              accessibilityLabel={ui.ok}
                style={({ pressed }) => [styles.infoCloseButton, pressed && styles.footerPressed]}>
              <Text style={styles.infoCloseText}>{ui.ok}</Text>
            </HomeButton>
          </View>
        </View>
      </Modal>

      <LoginOnboardingFlow
        onClose={() => setAuthFlowVisible(false)}
        onAuthenticated={markAuthenticated}
        onFinish={finishSignIn}
        onStartLesson={finishAndStartLesson}
        initialProvider={signedInUser ? 'Email' : null}
        initialAnswers={profileAnswers}
        visible={authFlowVisible}
      />

      <Modal
        animationType="fade"
        onRequestClose={() => setProfileView(null)}
        transparent
        visible={profileView !== null}>
        <View style={styles.infoOverlay}>
          {profileView === 'overview' ? (
            <View accessibilityRole="alert" style={styles.infoCard}>
              <View style={styles.profileHeading}>
                <View style={styles.profileAvatar}>
                  <Text style={styles.profileAvatarInitial}>{(signedInUser?.displayName || signedInUser?.email || 'E').charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.profileIdentity}>
                  <Text style={styles.profileName}>{signedInUser?.displayName || signedInUser?.email}</Text>
                  <Text style={styles.profileProvider}>{ui.account}</Text>
                </View>
              </View>
              <HomeButton
                accessibilityRole="button"
                onPress={() => setProfileView('personal')}
                accessibilityLabel={ui.personal}
                style={({ pressed }) => [styles.personalInfoButton, pressed && styles.footerPressed]}>
                <Text style={styles.personalInfoText}>{ui.personal}</Text>
                <Text style={styles.personalInfoArrow}>›</Text>
              </HomeButton>
              <HomeButton
                accessibilityRole="button"
                onPress={() => {
                  void authService.logout().finally(() => {
                    setProfileAnswers({});
                    setProfileView(null);
                  });
                }}
                accessibilityLabel={ui.logout}
                style={({ pressed }) => [styles.logoutButton, pressed && styles.footerPressed]}>
                <Text style={styles.logoutButtonText}>{ui.logout}</Text>
              </HomeButton>
              <HomeButton
                accessibilityRole="button"
                onPress={() => setProfileView(null)}
                accessibilityLabel={ui.close}
                style={({ pressed }) => [styles.modalCancelButton, pressed && styles.footerPressed]}>
                <Text style={styles.modalCancelText}>{ui.close}</Text>
              </HomeButton>
            </View>
          ) : (
            <View accessibilityRole="alert" style={styles.infoCard}>
              <HomeButton
                accessibilityRole="button"
                onPress={() => setProfileView('overview')}
                accessibilityLabel={ui.profileBack}
                style={({ pressed }) => [styles.profileBackButton, pressed && styles.footerPressed]}>
                <Text style={styles.profileBackText}>{ui.profileBack}</Text>
              </HomeButton>
              <Text style={styles.infoTitle}>{ui.personal}</Text>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>{ui.displayName}</Text>
                <Text style={styles.personalInfoValue}>{signedInUser?.displayName || signedInUser?.email}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>{ui.method}</Text>
                <Text style={styles.personalInfoValue}>{ui.email}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>{ui.experience}</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.experience ?? ui.missing}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>{ui.difficulties}</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.difficulties?.join(', ') || ui.missing}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>{ui.dailyTime}</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.dailyTime ?? ui.missing}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>{ui.level}</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.level ?? ui.missing}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>{ui.purpose}</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.purpose ?? ui.missing}</Text>
              </View>
              <HomeButton
                accessibilityRole="button"
                onPress={() => {
                  setProfileView(null);
                  setAuthFlowVisible(true);
                }}
                accessibilityLabel={ui.change}
                style={({ pressed }) => [styles.changeRoadmapButton, pressed && styles.footerPressed]}>
                <Text style={styles.changeRoadmapButtonText}>{ui.change}</Text>
              </HomeButton>
            </View>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  listTile: { minHeight: 72, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  listText: { flex: 1, minWidth: 0 },
  halfTile: { width: '48.5%' },
  columnTile: { flex: 1 },
  target:{minHeight:44,minWidth:44},hover:{outlineColor:'#6685A2',outlineWidth:1,outlineStyle:'solid'},focus:{outlineColor:'#659818',outlineWidth:3,outlineStyle:'solid',outlineOffset:-3},
  cta:{minHeight:58,backgroundColor:palette.green,borderRadius:18,flexDirection:'row',gap:12,alignItems:'center',justifyContent:'center',marginTop:16},
  ctaText:{color:palette.ink,fontWeight:'800',fontSize:18},section:{fontSize:21,fontWeight:'700',color:palette.white,marginTop:24,marginBottom:12},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:12},tile:{padding:16,minHeight:122,gap:10,backgroundColor:palette.surface,borderRadius:18,borderWidth:1,borderColor:palette.border},
  tileTitle:{color:palette.white,fontSize:17,fontWeight:'700'},tileCopy:{fontSize:13,lineHeight:19,color:palette.muted,marginTop:3},
  links:{marginTop:12,flexDirection:'row',justifyContent:'space-between'},link:{flexDirection:'row',alignItems:'center',gap:8},linkText:{fontSize:13,color:palette.muted},
  safeArea: {
    flex: 1,
    backgroundColor: palette.background,
  },
  scrollContent: {
    flexGrow: 1,
  },
  page: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 28,
  },
  brand: {
    color: palette.white,
    fontFamily: 'serif',
    fontSize: 34,
    fontStyle: 'italic',
    letterSpacing: -2,
  },
  topBar: {
    marginBottom: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  loginButton: {
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 15,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 46,
    minWidth: 104,
    paddingHorizontal: 12,
  },
  loginButtonText: {
    color: palette.white,
    fontSize: 12,
    fontWeight: '600',
  },
  avatarButton: {
    alignItems: 'center',
    backgroundColor: palette.green,
    borderColor: palette.border,
    borderRadius: 21,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  avatarInitial: {
    color: palette.ink,
    fontSize: 19,
    fontWeight: '800',
  },
  footerPressed: {
    opacity: 0.76,
    transform: [{ scale: 0.97 }],
  },
  infoOverlay: {
    alignItems: 'center',
    backgroundColor: '#00000099',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    maxWidth: 360,
    padding: 22,
    width: '100%',
  },
  infoTitle: {
    color: palette.background,
    fontSize: 23,
    fontWeight: '700',
  },
  infoDescription: {
    color: '#536078',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 10,
  },
  infoCloseButton: {
    alignItems: 'center',
    alignSelf: 'flex-end',
    backgroundColor: palette.green,
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: 20,
    minHeight: 44,
    paddingHorizontal: 18,
  },
  infoCloseText: {
    color: palette.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  modalCancelButton: {
    alignItems: 'center',
    alignSelf: 'center',
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 44,
    paddingHorizontal: 16,
  },
  modalCancelText: {
    color: '#536078',
    fontSize: 14,
    fontWeight: '600',
  },
  profileHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  profileAvatar: {
    alignItems: 'center',
    backgroundColor: palette.green,
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  profileAvatarInitial: {
    color: palette.ink,
    fontSize: 22,
    fontWeight: '800',
  },
  profileIdentity: {
    flex: 1,
  },
  profileName: {
    color: palette.background,
    fontSize: 16,
    fontWeight: '700',
  },
  profileProvider: {
    color: '#68738A',
    fontSize: 12,
    marginTop: 3,
  },
  personalInfoButton: {
    alignItems: 'center',
    borderBottomColor: '#E8EAF0',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    minHeight: 50,
  },
  personalInfoText: {
    color: palette.background,
    fontSize: 14,
    fontWeight: '600',
  },
  personalInfoArrow: {
    color: '#526078',
    fontSize: 25,
  },
  logoutButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 44,
    paddingHorizontal: 2,
  },
  logoutButtonText: {
    color: '#C43C4B',
    fontSize: 14,
    fontWeight: '600',
  },
  profileBackButton: {
    alignSelf: 'flex-start',
    marginBottom: 14,
    paddingVertical: 4,
    paddingRight: 10,
  },
  profileBackText: {
    color: '#536078',
    fontSize: 14,
    fontWeight: '600',
  },
  personalInfoRow: {
    borderBottomColor: '#E8EAF0',
    borderBottomWidth: 1,
    paddingVertical: 14,
  },
  personalInfoLabel: {
    color: '#526078',
    fontSize: 12,
  },
  personalInfoValue: {
    color: palette.background,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 5,
  },
  changeRoadmapButton: {
    alignItems: 'center',
    backgroundColor: palette.green,
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: 18,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  changeRoadmapButtonText: { color: palette.ink, fontSize: 14, fontWeight: '700' },
});
