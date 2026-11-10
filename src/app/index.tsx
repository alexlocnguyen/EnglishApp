import { StatusBar } from 'expo-status-bar';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BookOpen, History, GraduationCap, RotateCcw, Settings, ShieldCheck } from 'lucide';
import { MorphIcon } from 'morphicons/react-native';
import { LoginOnboardingFlow, type LoginProvider, type SurveyAnswers } from '@/components/LoginOnboardingFlow';
import { PressableScale } from '@/components/PressableScale';
import { authService } from '@/services/auth-service';
import { getCurrentLearningUser } from '@/services/learning-api';
import type { AuthUser } from '@/services/auth-provider';

const COLORS = {
  background: '#111A3E',
  primary: '#8ABF26',
  secondary: '#B4E66B',
  white: '#F8FAFF',
  mutedWhite: '#B8C2DF',
  surface: '#1A2753',
  border: '#344578',
};

type MenuItem = {
  label: string;
  icon: typeof BookOpen;
  width: `${number}%`;
  color: string;
  href?: Href;
  adminOnly?: boolean;
};

const MENU_ITEMS: MenuItem[] = [
  {
    label: 'Luyện tập',
    icon: BookOpen,
    width: '100%',
    color: COLORS.primary,
    href: '/TrangChonChuDe' as Href,
  },
  { label: 'Lịch sử', icon: History, width: '88%', color: COLORS.secondary, href: '/TrangLichSu' as Href },
  { label: 'Chương trình học', icon: GraduationCap, width: '82%', color: COLORS.secondary, href: '/TrangBaiHoc' as Href },
  { label: 'Ôn tập', icon: RotateCcw, width: '76%', color: COLORS.secondary, href: '/TrangTuVung' as Href },
  { label: 'Quản trị', icon: ShieldCheck, width: '70%', color: COLORS.secondary, href: '/TrangQuanTri' as Href, adminOnly: true },
  { label: 'Cài đặt', icon: Settings, width: '64%', color: COLORS.secondary, href: '/TrangCaiDat' as Href },
];

function SlantedMenuButton({
  label,
  icon,
  width,
  color,
  href,
}: MenuItem) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={href ? () => router.push(href) : undefined}
      style={[styles.menuButton, { width }] }>
      <View style={[styles.buttonBody, { backgroundColor: color }]} />
      <View style={[styles.buttonTip, { borderTopColor: color }]} />
      <View style={styles.menuButtonContent}>
        <MorphIcon icon={icon} size={21} color={COLORS.background} strokeWidth={2} spring="snappy" />
        <Text style={styles.menuButtonText}>{label}</Text>
      </View>
      <Text style={styles.menuChevron}>›</Text>
    </PressableScale>
  );
}

export default function HomeScreen() {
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
            <Text accessibilityLabel="Elevate" style={styles.brand}>Elevate</Text>
            {signedInUser ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Mở hồ sơ người dùng"
                onPress={() => setProfileView('overview')}
                style={({ pressed }) => [styles.avatarButton, pressed && styles.footerPressed]}>
                <Text style={styles.avatarInitial}>{(signedInUser.displayName || signedInUser.email || 'E').charAt(0).toUpperCase()}</Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => setAuthFlowVisible(true)}
                style={({ pressed }) => [styles.loginButton, pressed && styles.footerPressed]}>
                <Text style={styles.loginButtonText}>Đăng nhập</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.hero}>
            <Text style={styles.eyebrow}>MỖI NGÀY TIẾN BỘ MỘT CHÚT</Text>
            <Text style={styles.greeting}>Nói tiếng Anh tự tin hơn</Text>
            <Text style={styles.tagline}>
              Từng cuộc trò chuyện giúp bạn tiến gần hơn tới mục tiêu.
            </Text>
            <View style={styles.goalPill}>
              <View style={styles.goalDot} />
              <Text style={styles.dailyGoal}>15 phút mỗi ngày</Text>
            </View>
          </View>

          <View style={styles.menu}>
            {MENU_ITEMS.filter((item) => !item.adminOnly || isAdmin).map((item) => (
              <SlantedMenuButton key={item.label} {...item} />
            ))}
          </View>

          <View style={styles.homeFooter}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Thông tin về ElevateEnglish"
              onPress={() => setInfoVisible(true)}
              style={({ pressed }) => [styles.infoButton, pressed && styles.footerPressed]}>
              <Text style={styles.infoIcon}>i</Text>
            </Pressable>

            <View accessibilityLabel="Linh vật Elevate" style={styles.mascot}>
              <Image
                contentFit="contain"
                source={require('@/assets/images/elevate-mascot.png')}
                style={styles.mascotImage}
              />
            </View>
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
            <Text style={styles.infoTitle}>Về ElevateEnglish</Text>
            <Text style={styles.infoDescription}>
              Ứng dụng giúp bạn luyện nói tiếng Anh mỗi ngày qua các chủ đề gần gũi, từ vựng và phần phản hồi sau buổi học.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setInfoVisible(false)}
              style={({ pressed }) => [styles.infoCloseButton, pressed && styles.footerPressed]}>
              <Text style={styles.infoCloseText}>Đã hiểu</Text>
            </Pressable>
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
                  <Text style={styles.profileProvider}>Tài khoản Elevate</Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setProfileView('personal')}
                style={({ pressed }) => [styles.personalInfoButton, pressed && styles.footerPressed]}>
                <Text style={styles.personalInfoText}>Thông tin cá nhân</Text>
                <Text style={styles.personalInfoArrow}>›</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void authService.logout().finally(() => {
                    setProfileAnswers({});
                    setProfileView(null);
                  });
                }}
                style={({ pressed }) => [styles.logoutButton, pressed && styles.footerPressed]}>
                <Text style={styles.logoutButtonText}>Đăng xuất</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setProfileView(null)}
                style={({ pressed }) => [styles.modalCancelButton, pressed && styles.footerPressed]}>
                <Text style={styles.modalCancelText}>Đóng</Text>
              </Pressable>
            </View>
          ) : (
            <View accessibilityRole="alert" style={styles.infoCard}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setProfileView('overview')}
                style={({ pressed }) => [styles.profileBackButton, pressed && styles.footerPressed]}>
                <Text style={styles.profileBackText}>‹  Hồ sơ</Text>
              </Pressable>
              <Text style={styles.infoTitle}>Thông tin cá nhân</Text>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>Tên hiển thị</Text>
                <Text style={styles.personalInfoValue}>{signedInUser?.displayName || signedInUser?.email}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>Đăng nhập bằng</Text>
                <Text style={styles.personalInfoValue}>Email và mật khẩu</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>Kinh nghiệm tiếng Anh</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.experience ?? 'Chưa cung cấp'}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>Khó khăn muốn cải thiện</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.difficulties?.join(', ') || 'Chưa cung cấp'}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>Thời gian học mỗi ngày</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.dailyTime ?? 'Chưa cung cấp'}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>Trình độ hiện tại</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.level ?? 'Chưa cung cấp'}</Text>
              </View>
              <View style={styles.personalInfoRow}>
                <Text style={styles.personalInfoLabel}>Mục đích học</Text>
                <Text style={styles.personalInfoValue}>{profileAnswers.purpose ?? 'Chưa cung cấp'}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setProfileView(null);
                  setAuthFlowVisible(true);
                }}
                style={({ pressed }) => [styles.changeRoadmapButton, pressed && styles.footerPressed]}>
                <Text style={styles.changeRoadmapButtonText}>Thay đổi lộ trình</Text>
              </Pressable>
            </View>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    flexGrow: 1,
  },
  page: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 480,
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 28,
  },
  brand: {
    color: COLORS.white,
    fontFamily: 'serif',
    fontSize: 34,
    fontStyle: 'italic',
    letterSpacing: -2,
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  loginButton: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 15,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 46,
    minWidth: 104,
    paddingHorizontal: 12,
  },
  loginButtonText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '600',
  },
  avatarButton: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: COLORS.border,
    borderRadius: 21,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  avatarInitial: {
    color: '#4285F4',
    fontSize: 19,
    fontWeight: '800',
  },
  facebookInitial: {
    color: '#1877F2',
  },
  hero: {
    alignItems: 'flex-start',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 26,
    borderWidth: 1,
    marginTop: 22,
    overflow: 'hidden',
    padding: 21,
    position: 'relative',
  },
  eyebrow: {
    color: COLORS.secondary,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  greeting: {
    color: COLORS.white,
    fontFamily: 'serif',
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 39,
    marginTop: 11,
  },
  tagline: {
    color: COLORS.mutedWhite,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
  },
  goalPill: {
    alignItems: 'center',
    backgroundColor: '#B4E66B18',
    borderColor: '#B4E66B42',
    borderRadius: 30,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    minHeight: 36,
    paddingHorizontal: 12,
  },
  goalDot: {
    backgroundColor: COLORS.secondary,
    borderRadius: 4,
    height: 7,
    width: 7,
  },
  dailyGoal: {
    color: COLORS.secondary,
    fontSize: 12,
    fontWeight: '700',
  },
  menu: {
    gap: 10,
    marginTop: 24,
    width: '100%',
  },
  homeFooter: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 'auto',
    height: 196,
    overflow: 'hidden',
    position: 'relative',
  },
  infoButton: {
    alignItems: 'center',
    alignSelf: 'flex-end',
    justifyContent: 'center',
    marginBottom: 14,
    minHeight: 44,
    width: 44,
    zIndex: 2,
  },
  infoIcon: {
    borderColor: '#E8EAF2B0',
    borderRadius: 14,
    borderWidth: 1.4,
    color: COLORS.mutedWhite,
    fontFamily: 'serif',
    fontSize: 17,
    fontStyle: 'italic',
    fontWeight: '600',
    height: 28,
    lineHeight: 25,
    textAlign: 'center',
    width: 28,
  },
  mascot: {
    bottom: -25,
    position: 'absolute',
    right: -23,
    height: 205,
    width: 205,
  },
  mascotImage: {
    height: '100%',
    width: '100%',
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
    color: COLORS.background,
    fontFamily: 'serif',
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
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: 20,
    minHeight: 44,
    paddingHorizontal: 18,
  },
  infoCloseText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  modalCancelButton: {
    alignItems: 'center',
    alignSelf: 'center',
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 40,
    paddingHorizontal: 16,
  },
  modalCancelText: {
    color: '#536078',
    fontSize: 14,
    fontWeight: '600',
  },
  previewNote: {
    color: '#7A8498',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 16,
    textAlign: 'center',
  },
  profileHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  profileAvatar: {
    alignItems: 'center',
    backgroundColor: '#EEF3FF',
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  profileAvatarInitial: {
    color: '#4285F4',
    fontSize: 22,
    fontWeight: '800',
  },
  profileIdentity: {
    flex: 1,
  },
  profileName: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: '700',
  },
  profileProvider: {
    color: '#68738A',
    fontSize: 12,
    marginTop: 3,
  },
  streakCard: {
    alignItems: 'center',
    backgroundColor: '#FFF7E8',
    borderColor: '#FFE2AD',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 13,
    marginTop: 20,
    padding: 15,
  },
  streakEmoji: {
    fontSize: 32,
  },
  streakCount: {
    color: '#9B5C00',
    fontSize: 19,
    fontWeight: '800',
  },
  streakCaption: {
    color: '#815F30',
    fontSize: 12,
    marginTop: 2,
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
    color: COLORS.background,
    fontSize: 14,
    fontWeight: '600',
  },
  personalInfoArrow: {
    color: '#7A8498',
    fontSize: 25,
  },
  logoutButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 40,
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
    color: '#7A8498',
    fontSize: 12,
  },
  personalInfoValue: {
    color: COLORS.background,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 5,
  },
  changeRoadmapButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    justifyContent: 'center',
    marginTop: 18,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  changeRoadmapButtonText: { color: COLORS.white, fontSize: 14, fontWeight: '700' },
  menuButton: {
    alignItems: 'center',
    height: 58,
    justifyContent: 'center',
    position: 'relative',
  },
  buttonBody: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 32,
    top: 0,
  },
  buttonTip: {
    borderRightColor: 'transparent',
    borderRightWidth: 34,
    borderTopWidth: 58,
    position: 'absolute',
    right: 0,
    top: 0,
    width: 0,
  },
  menuButtonContent: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    paddingHorizontal: 42,
    zIndex: 1,
  },
  menuButtonText: {
    color: COLORS.background,
    fontFamily: 'serif',
    fontSize: 18,
    fontWeight: '700',
  },
  menuChevron: {
    color: COLORS.background,
    fontSize: 27,
    lineHeight: 30,
    position: 'absolute',
    right: 37,
    zIndex: 2,
  },
});
