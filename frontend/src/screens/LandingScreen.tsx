import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BillPayLogo, brandFontFamily } from '../components/BillPayLogo';
import { Icon, IconName } from '../components/Icon';
import { colors as c } from '../theme';

type SectionName = 'Overview' | 'Features' | 'How it works' | 'Security';

const slides: { eyebrow: string; title: string; accent: string; description: string; icon: IconName; note: string }[] = [
  { eyebrow: 'A CLEARER MONEY ROUTINE', title: 'Bring your bills into', accent: 'better focus.', description: 'Keep due dates, recurring services and savings plans together in one calm, private workspace.', icon: 'LayoutDashboard', note: 'Your month, made easier to scan' },
  { eyebrow: 'STAY AHEAD OF DUE DATES', title: 'Know what is due', accent: 'before it arrives.', description: 'See upcoming bills and payment status together, so important dates do not get lost in the month.', icon: 'CalendarDays', note: 'A timely nudge for what matters' },
  { eyebrow: 'MAKE RECURRING COSTS VISIBLE', title: 'Keep subscriptions', accent: 'in good order.', description: 'Review renewals, spot repeated services and understand your regular monthly commitments.', icon: 'RefreshCw', note: 'Renewals and recurring plans, together' },
  { eyebrow: 'MOVE TOWARD WHAT MATTERS', title: 'Give your savings', accent: 'a steady direction.', description: 'Set a goal, record contributions and see the progress you are making at your own pace.', icon: 'Target', note: 'Small steps, clearly tracked' },
];

const features: { icon: IconName; title: string; body: string; color: string; tint: string }[] = [
  { icon: 'ReceiptText', title: 'Bills without the scramble', body: 'Organize providers, amounts and due dates, then review unpaid and settled bills in one place.', color: c.blue, tint: c.blueTint },
  { icon: 'ArrowLeftRight', title: 'Payment history you can follow', body: 'Keep transaction references and payment statuses connected to the bill they belong to.', color: c.purple, tint: c.purpleTint },
  { icon: 'RefreshCw', title: 'Recurring costs in view', body: 'Track subscription cycles, renewal dates and duplicate services before they get overlooked.', color: c.teal, tint: c.tealTint },
  { icon: 'Target', title: 'Savings progress that feels real', body: 'Create goals, add contributions and follow your progress toward the things you care about.', color: c.success, tint: c.successTint },
];

export function LandingScreen({ onSignIn, onRegister }: { onSignIn: () => void; onRegister: () => void }) {
  const { width } = useWindowDimensions();
  const compact = width < 780;
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sectionOffsets = useRef<Record<SectionName, number>>({ Overview: 0, Features: 0, 'How it works': 0, Security: 0 });
  const [activeSlide, setActiveSlide] = useState(0);
  const slide = slides[activeSlide];
  const textEntrance = useRef(new Animated.Value(0)).current;
  const floatMotion = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    textEntrance.setValue(0);
    Animated.timing(textEntrance, {
      toValue: 1,
      duration: 620,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [activeSlide, textEntrance]);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((current) => (current + 1) % slides.length);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(floatMotion, { toValue: 1, duration: 2300, useNativeDriver: true }),
      Animated.timing(floatMotion, { toValue: 0, duration: 2300, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [floatMotion]);

  function goTo(name: SectionName) {
    scrollRef.current?.scrollTo({ y: sectionOffsets.current[name], animated: true });
  }

  function trackSection(name: SectionName) {
    return (event: { nativeEvent: { layout: { y: number } } }) => { sectionOffsets.current[name] = event.nativeEvent.layout.y; };
  }

  return <View style={s.page}>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="BillPay home" onPress={() => goTo('Overview')} style={s.brand}>
        <BillPayLogo size="medium" tagline />
      </Pressable>
      {!compact && <View style={s.nav}>
        {(['Overview', 'Features', 'How it works', 'Security'] as SectionName[]).map((item) => <Pressable key={item} onPress={() => goTo(item)} style={({ pressed }) => [s.navLink, pressed && s.pressed]}><Text style={s.navText}>{item}</Text></Pressable>)}
      </View>}
      <View style={s.headerActions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Login to BillPay" onPress={onSignIn} style={({ pressed }) => [s.loginButton, pressed && s.pressed]}><Text style={s.loginText}>Login</Text><Icon name="UserRound" size={14} color={c.blue} /></Pressable>
        {!compact && <Pressable accessibilityRole="button" onPress={onRegister} style={({ pressed }) => [s.startButton, pressed && s.pressed]}><Text style={s.startText}>Get started</Text></Pressable>}
      </View>
    </View>
    {compact && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.mobileNav}>
      {(['Overview', 'Features', 'How it works', 'Security'] as SectionName[]).map((item) => <Pressable key={item} onPress={() => goTo(item)} style={s.mobileNavLink}><Text style={s.navText}>{item}</Text></Pressable>)}
    </ScrollView>}

    <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false}>
      <View onLayout={trackSection('Overview')} style={[s.hero, compact && s.heroCompact]}>
        <Animated.View style={[s.heroCopy, compact && s.heroCopyCompact, { opacity: textEntrance, transform: [{ translateX: textEntrance.interpolate({ inputRange: [0, 1], outputRange: [42, 0] }) }] }]}>
          <Text style={s.eyebrow}>{slide.eyebrow}</Text>
          <Text style={[s.heroTitle, compact && s.heroTitleCompact]}>{slide.title}{'\n'}<Text style={s.heroAccent}>{slide.accent}</Text></Text>
          <Text style={s.heroDescription}>{slide.description}</Text>
          <View style={[s.heroActions, compact && s.heroActionsCompact]}>
            <Pressable accessibilityRole="button" onPress={onRegister} style={({ pressed }) => [s.primaryButton, pressed && s.pressed]}><Text style={s.primaryButtonText}>Create your account</Text><Icon name="ArrowRight" size={17} color={c.white} /></Pressable>
            <Pressable accessibilityRole="button" onPress={() => goTo('Features')} style={({ pressed }) => [s.secondaryButton, pressed && s.pressed]}><Text style={s.secondaryButtonText}>Explore BillPay</Text></Pressable>
          </View>
          <View style={s.heroTrust}><Icon name="ShieldCheck" size={16} color={c.success} /><Text style={s.heroTrustText}>Private account data, organized around you</Text></View>
        </Animated.View>

        <View style={[s.visualWrap, compact && s.visualWrapCompact]}>
          <View style={s.visualBackdrop} />
          <View style={s.visualOrbitOne} /><View style={s.visualOrbitTwo} />
          <View style={s.previewCard}>
            <View style={s.previewHeader}><View><Text style={s.previewEyebrow}>BILLPAY WORKSPACE</Text><Text style={s.previewTitle}>A little more clarity</Text></View><View style={s.previewBadge}><Icon name={slide.icon} size={18} color={c.blue} /></View></View>
            <View style={s.previewDivider} />
            <View style={s.previewRow}><View style={[s.previewIcon, { backgroundColor: c.blueTint }]}><Icon name="CalendarClock" size={17} color={c.blue} /></View><View style={s.previewText}><Text style={s.previewLabel}>Bills and due dates</Text><Text style={s.previewSub}>Know what needs attention</Text></View><Icon name="ChevronRight" size={16} color={c.faint} /></View>
            <View style={s.previewRow}><View style={[s.previewIcon, { backgroundColor: c.purpleTint }]}><Icon name="RefreshCw" size={17} color={c.purple} /></View><View style={s.previewText}><Text style={s.previewLabel}>Recurring services</Text><Text style={s.previewSub}>Keep renewals on your radar</Text></View><Icon name="ChevronRight" size={16} color={c.faint} /></View>
            <View style={s.previewRow}><View style={[s.previewIcon, { backgroundColor: c.successTint }]}><Icon name="Target" size={17} color={c.success} /></View><View style={s.previewText}><Text style={s.previewLabel}>Savings goals</Text><Text style={s.previewSub}>Celebrate steady progress</Text></View><Icon name="ChevronRight" size={16} color={c.faint} /></View>
            <View style={s.previewFooter}><Icon name="LockKeyhole" size={13} color={c.success} /><Text style={s.previewFooterText}>Your account stays yours</Text></View>
          </View>
          <Animated.View style={[s.floatNote, s.floatNoteTop, { transform: [{ translateY: floatMotion.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }] }]}><View style={s.floatNoteIcon}><Icon name="Bell" size={15} color={c.blue} /></View><View><Text style={s.floatNoteTitle}>A useful reminder</Text><Text style={s.floatNoteSub}>A due date is coming up</Text></View></Animated.View>
          <Animated.View style={[s.floatNote, s.floatNoteBottom, { transform: [{ translateY: floatMotion.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) }] }]}><View style={[s.floatNoteIcon, { backgroundColor: c.successTint }]}><Icon name="TrendingUp" size={15} color={c.success} /></View><View><Text style={s.floatNoteTitle}>{slide.note}</Text><Text style={s.floatNoteSub}>A calmer way to stay organized</Text></View></Animated.View>
        </View>
        <View style={[s.slideDots, compact && s.slideDotsCompact]}>{slides.map((item, index) => <Pressable key={item.eyebrow} accessibilityRole="button" accessibilityLabel={`Show introduction ${index + 1}`} accessibilityState={{ selected: activeSlide === index }} onPress={() => setActiveSlide(index)} style={[s.slideDot, activeSlide === index && s.slideDotActive]} />)}</View>
      </View>

      <View onLayout={trackSection('Features')} style={s.section}>
        <View style={s.sectionHeading}><Text style={s.eyebrow}>EVERYDAY FINANCES, TOGETHER</Text><Text style={[s.sectionTitle, compact && s.sectionTitleCompact]}>A thoughtful place for the money details.</Text><Text style={s.sectionDescription}>BillPay brings your regular money tasks into one clear view, so it is easier to understand what is happening and what comes next.</Text></View>
        <View style={[s.featureGrid, compact && s.featureGridCompact]}>{features.map((feature) => <View key={feature.title} style={s.featureCard}><View style={[s.featureIcon, { backgroundColor: feature.tint }]}><Icon name={feature.icon} size={21} color={feature.color} /></View><Text style={s.featureTitle}>{feature.title}</Text><Text style={s.featureBody}>{feature.body}</Text></View>)}</View>
      </View>

      <View onLayout={trackSection('How it works')} style={[s.processSection, compact && s.processSectionCompact]}>
        <View style={s.sectionHeading}><Text style={s.eyebrow}>SIMPLE BY DESIGN</Text><Text style={[s.sectionTitle, compact && s.sectionTitleCompact]}>A little structure goes a long way.</Text><Text style={s.sectionDescription}>Start with the information you already have. Add details as your routines change.</Text></View>
        <View style={[s.steps, compact && s.stepsCompact]}>
          {[
            { n: '01', icon: 'ReceiptText' as IconName, title: 'Add your regular bills', body: 'Record providers, due dates and payment amounts that matter to you.' },
            { n: '02', icon: 'CalendarDays' as IconName, title: 'Review what is coming', body: 'See upcoming bills and renewals before the month gets busy.' },
            { n: '03', icon: 'Target' as IconName, title: 'Keep your plans moving', body: 'Track payment history and make progress toward your savings goals.' },
          ].map((step) => <View key={step.n} style={s.stepCard}><Text style={s.stepNumber}>{step.n}</Text><View style={s.stepIcon}><Icon name={step.icon} size={19} color={c.blue} /></View><Text style={s.stepTitle}>{step.title}</Text><Text style={s.stepBody}>{step.body}</Text></View>)}
        </View>
      </View>

      <View onLayout={trackSection('Security')} style={[s.securitySection, compact && s.securitySectionCompact]}>
        <View style={s.securitySeal}><Icon name="ShieldCheck" size={28} color={c.blue} /></View>
        <View style={s.securityCopy}><Text style={s.eyebrow}>YOUR FINANCES STAY PERSONAL</Text><Text style={s.securityTitle}>A private view, built around your account.</Text><Text style={s.sectionDescription}>BillPay keeps financial records scoped to the signed-in account and protects passwords with secure hashing. You choose which reminders and updates to receive.</Text></View>
        <Pressable accessibilityRole="button" onPress={onRegister} style={({ pressed }) => [s.securityAction, pressed && s.pressed]}><Text style={s.securityActionText}>Set up your account</Text><Icon name="ArrowRight" size={16} color={c.blue} /></Pressable>
      </View>

      <View style={[s.bottomCta, compact && s.bottomCtaCompact]}><View style={{ flex: 1 }}><Text style={s.bottomCtaEyebrow}>MAKE SPACE FOR WHAT MATTERS</Text><Text style={[s.bottomCtaTitle, compact && s.bottomCtaTitleCompact]}>Bring more calm to your money routine.</Text></View><Pressable accessibilityRole="button" onPress={onRegister} style={({ pressed }) => [s.ctaButton, pressed && s.pressed]}><Text style={s.ctaButtonText}>Get started</Text><Icon name="ArrowRight" size={16} color={c.white} /></Pressable></View>

      <View style={[s.footer, compact && s.footerCompact]}>
        <View style={s.footerBrand}><BillPayLogo size="small" tagline /></View>
        <Text style={s.footerCopy}>A clearer way to keep everyday finances in order.</Text>
        <View style={s.footerLinks}><Pressable onPress={() => goTo('Features')}><Text style={s.footerLink}>Features</Text></Pressable><Pressable onPress={() => goTo('Security')}><Text style={s.footerLink}>Privacy</Text></Pressable><Pressable onPress={onSignIn}><Text style={s.footerLink}>Sign in</Text></Pressable></View>
        <Text style={s.copyright}>BillPay · Your financial information belongs to you.</Text>
      </View>
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.white }, header: { height: 76, paddingHorizontal: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: c.border, backgroundColor: c.white },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 190 }, brandMark: { width: 39, height: 39, borderRadius: 14, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' }, brandMarkText: { color: c.white, fontSize: 19, fontWeight: '900' }, brandName: { color: c.navy, fontSize: 20, fontWeight: '900', letterSpacing: -0.8 }, brandDot: { color: c.blue } as any, brandCaption: { color: c.muted, fontSize: 7, fontWeight: '800', letterSpacing: 1.25, marginTop: 1 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 6 }, navLink: { paddingHorizontal: 15, paddingVertical: 12, borderRadius: 10 }, navText: { color: c.text, fontSize: 12, fontWeight: '700' }, headerActions: { minWidth: 190, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }, loginButton: { minHeight: 40, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: c.blue, borderRadius: 9 }, loginText: { color: c.blue, fontSize: 12, fontWeight: '800' }, startButton: { paddingHorizontal: 17, paddingVertical: 11, borderRadius: 9, backgroundColor: c.blue }, startText: { color: c.white, fontSize: 11, fontWeight: '800' }, pressed: { opacity: 0.78 }, mobileNav: { paddingHorizontal: 14, paddingVertical: 8, gap: 8, borderBottomWidth: 1, borderBottomColor: c.border }, mobileNavLink: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: c.background },
  hero: { maxWidth: 1320, width: '100%', minHeight: 590, alignSelf: 'center', paddingHorizontal: 48, paddingTop: 64, paddingBottom: 54, flexDirection: 'row', alignItems: 'center', gap: 40, position: 'relative' }, heroCompact: { minHeight: 0, paddingHorizontal: 22, paddingTop: 44, paddingBottom: 64, flexDirection: 'column', alignItems: 'stretch', gap: 30 }, heroCopy: { flex: 1, maxWidth: 570 }, heroCopyCompact: { maxWidth: '100%' }, eyebrow: { color: c.blue, fontSize: 10, fontWeight: '900', letterSpacing: 1.45 }, heroTitle: { color: c.text, fontFamily: brandFontFamily, fontSize: 58, lineHeight: 65, fontWeight: '900', letterSpacing: -2.7, marginTop: 17 }, heroTitleCompact: { fontSize: 43, lineHeight: 48, letterSpacing: -1.8 }, heroAccent: { color: c.blue }, heroDescription: { maxWidth: 480, color: c.muted, fontSize: 16, lineHeight: 25, marginTop: 20 }, heroActions: { flexDirection: 'row', alignItems: 'center', gap: 13, marginTop: 27 }, heroActionsCompact: { flexWrap: 'wrap' }, primaryButton: { minHeight: 48, paddingHorizontal: 19, borderRadius: 9, backgroundColor: c.blue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }, primaryButtonText: { color: c.white, fontSize: 12, fontWeight: '800' }, secondaryButton: { minHeight: 46, paddingHorizontal: 15, justifyContent: 'center' }, secondaryButtonText: { color: c.blue, fontSize: 12, fontWeight: '800' }, heroTrust: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24 }, heroTrustText: { color: c.muted, fontSize: 10, fontWeight: '600' },
  visualWrap: { flex: 1, maxWidth: 565, minHeight: 430, justifyContent: 'center', alignItems: 'center', position: 'relative' }, visualWrapCompact: { width: '100%', maxWidth: 530, minHeight: 380, alignSelf: 'center' }, visualBackdrop: { position: 'absolute', width: '88%', height: '86%', borderRadius: 38, backgroundColor: c.blue, right: 0, top: 25 }, visualOrbitOne: { position: 'absolute', width: 250, height: 250, borderRadius: 125, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', top: 1, right: 5 }, visualOrbitTwo: { position: 'absolute', width: 170, height: 170, borderRadius: 85, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', top: 40, right: 45 }, previewCard: { width: '75%', maxWidth: 390, minWidth: 270, padding: 21, borderRadius: 20, backgroundColor: c.white, borderWidth: 1, borderColor: c.border, shadowColor: c.navy, shadowOffset: { width: 0, height: 15 }, shadowOpacity: 0.14, shadowRadius: 28, elevation: 5, zIndex: 2 }, previewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 }, previewEyebrow: { color: c.faint, fontSize: 7, fontWeight: '900', letterSpacing: 1.2 }, previewTitle: { color: c.text, fontSize: 17, fontWeight: '900', letterSpacing: -0.4, marginTop: 5 }, previewBadge: { width: 38, height: 38, borderRadius: 13, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center' }, previewDivider: { height: 1, backgroundColor: c.border, marginBottom: 5 }, previewRow: { minHeight: 66, borderBottomWidth: 1, borderBottomColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 11 }, previewIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, previewText: { flex: 1 }, previewLabel: { color: c.text, fontSize: 10, fontWeight: '800' }, previewSub: { color: c.muted, fontSize: 8, marginTop: 4 }, previewFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 14 }, previewFooterText: { color: c.success, fontSize: 8, fontWeight: '800' }, floatNote: { position: 'absolute', zIndex: 3, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderRadius: 13, backgroundColor: c.white, shadowColor: c.navy, shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.12, shadowRadius: 15, elevation: 4 }, floatNoteTop: { right: -2, top: 42 }, floatNoteBottom: { left: -5, bottom: 28 }, floatNoteIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center' }, floatNoteTitle: { color: c.text, fontSize: 9, fontWeight: '800' }, floatNoteSub: { color: c.muted, fontSize: 7, marginTop: 3 }, slideDots: { position: 'absolute', bottom: 26, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 9 }, slideDotsCompact: { bottom: 20 }, slideDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: c.navyBlue, backgroundColor: c.white }, slideDotActive: { backgroundColor: c.blue, borderColor: c.blue, width: 24 },
  section: { backgroundColor: c.background, paddingHorizontal: 48, paddingVertical: 78 }, sectionHeading: { maxWidth: 760, alignSelf: 'center', alignItems: 'center', marginBottom: 35 }, sectionTitle: { color: c.text, fontFamily: brandFontFamily, fontSize: 36, lineHeight: 43, fontWeight: '900', letterSpacing: -1.4, textAlign: 'center', marginTop: 12 }, sectionTitleCompact: { fontSize: 29, lineHeight: 35 }, sectionDescription: { maxWidth: 680, color: c.muted, fontSize: 13, lineHeight: 21, textAlign: 'center', marginTop: 10 }, featureGrid: { maxWidth: 1180, width: '100%', alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 15 }, featureGridCompact: { flexDirection: 'column' }, featureCard: { flexBasis: 250, flexGrow: 1, minHeight: 205, padding: 22, borderRadius: 17, backgroundColor: c.white, borderWidth: 1, borderColor: c.border }, featureIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, featureTitle: { color: c.text, fontSize: 14, fontWeight: '900', marginTop: 19 }, featureBody: { color: c.muted, fontSize: 11, lineHeight: 18, marginTop: 8 },
  processSection: { maxWidth: 1320, width: '100%', alignSelf: 'center', paddingHorizontal: 48, paddingVertical: 82 }, processSectionCompact: { paddingHorizontal: 22, paddingVertical: 56 }, steps: { flexDirection: 'row', gap: 15 }, stepsCompact: { flexDirection: 'column' }, stepCard: { flex: 1, minHeight: 190, padding: 21, borderRadius: 17, borderWidth: 1, borderColor: c.border, backgroundColor: c.white }, stepNumber: { color: c.blue, fontSize: 10, fontWeight: '900', letterSpacing: 1 }, stepIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center', marginTop: 13 }, stepTitle: { color: c.text, fontSize: 13, fontWeight: '900', marginTop: 15 }, stepBody: { color: c.muted, fontSize: 10, lineHeight: 17, marginTop: 7 },
  securitySection: { maxWidth: 1220, width: 'calc(100% - 96px)' as any, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 22, padding: 28, borderRadius: 20, backgroundColor: c.blueTint, marginBottom: 76 }, securitySectionCompact: { width: 'calc(100% - 36px)' as any, flexDirection: 'column', alignItems: 'flex-start', padding: 22, marginBottom: 50 }, securitySeal: { width: 58, height: 58, borderRadius: 19, backgroundColor: c.white, alignItems: 'center', justifyContent: 'center' }, securityCopy: { flex: 1 }, securityTitle: { color: c.text, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.7, marginTop: 8 }, securityAction: { minHeight: 42, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 9, backgroundColor: c.white }, securityActionText: { color: c.blue, fontSize: 10, fontWeight: '800' },
  bottomCta: { maxWidth: 1220, width: 'calc(100% - 96px)' as any, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 22, padding: 31, borderRadius: 20, backgroundColor: c.navy, marginBottom: 62 }, bottomCtaCompact: { width: 'calc(100% - 36px)' as any, flexDirection: 'column', alignItems: 'stretch', padding: 23, marginBottom: 45 }, bottomCtaEyebrow: { color: c.accent, fontSize: 8, fontWeight: '900', letterSpacing: 1.3 }, bottomCtaTitle: { color: c.white, fontSize: 23, fontWeight: '900', letterSpacing: -0.6, marginTop: 8 }, bottomCtaTitleCompact: { fontSize: 20, lineHeight: 26 }, ctaButton: { minHeight: 45, paddingHorizontal: 17, borderRadius: 9, backgroundColor: c.blue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }, ctaButtonText: { color: c.white, fontSize: 11, fontWeight: '800' },
  footer: { paddingHorizontal: 48, paddingTop: 29, paddingBottom: 25, borderTopWidth: 1, borderTopColor: c.border, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 19 }, footerCompact: { paddingHorizontal: 22, alignItems: 'flex-start', flexDirection: 'column' }, footerBrand: { flexDirection: 'row', alignItems: 'center', gap: 9 }, footerMark: { width: 32, height: 32, borderRadius: 11, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' }, footerMarkText: { color: c.white, fontSize: 16, fontWeight: '900' }, footerName: { color: c.navy, fontSize: 14, fontWeight: '900' }, footerCaption: { color: c.muted, fontSize: 6, fontWeight: '800', letterSpacing: 1, marginTop: 1 }, footerCopy: { flex: 1, minWidth: 190, color: c.muted, fontSize: 9 }, footerLinks: { flexDirection: 'row', gap: 17 }, footerLink: { color: c.navyBlue, fontSize: 9, fontWeight: '700' }, copyright: { width: '100%', color: c.faint, fontSize: 8, textAlign: 'center', marginTop: 5 },
});
