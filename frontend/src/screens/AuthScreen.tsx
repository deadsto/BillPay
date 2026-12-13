import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BillPayLogo, BillPayMark, bodyFontFamily, brandFontFamily, mediumFontFamily } from '../components/BillPayLogo';
import { Icon } from '../components/Icon';
import { Button, TextField } from '../components/ui';
import { colors as c, radius } from '../theme';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthScreen({ mode, setMode, email, setEmail, password, setPassword, fullName, setFullName, resetToken, resetUrl, busy, error, notice, onAuthenticate, onForgot, onReset, onBackToLanding }: {
  mode: AuthMode; setMode: (mode: AuthMode) => void; email: string; setEmail: (value: string) => void;
  password: string; setPassword: (value: string) => void; fullName: string; setFullName: (value: string) => void;
  resetToken: string | null; resetUrl: string; busy: boolean; error: string; notice: string;
  onAuthenticate: () => void; onForgot: () => void; onReset: () => void; onBackToLanding?: () => void;
}) {
  const { width } = useWindowDimensions(); const compact = width < 760;
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [validation, setValidation] = useState('');
  const motion = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(motion, { toValue: 1, duration: 1900, useNativeDriver: true }),
      Animated.timing(motion, { toValue: 0, duration: 1900, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [motion]);
  const title = mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : mode === 'forgot' ? 'Reset password' : 'Choose a new password';
  function submit() {
    setValidation('');
    if (mode !== 'reset' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setValidation('Enter a valid email address.'); return; }
    if (mode === 'register' && fullName.trim().length < 2) { setValidation('Enter your full name.'); return; }
    if (mode === 'login' && !password) { setValidation('Enter your password.'); return; }
    if ((mode === 'register' || mode === 'reset') && password.length < 8) { setValidation('Use a password with at least 8 characters.'); return; }
    if (mode === 'login' || mode === 'register') onAuthenticate();
    if (mode === 'forgot') onForgot();
    if (mode === 'reset') onReset();
  }
  const main = <View style={[s.layout, compact && s.layoutCompact]}>
    <View style={[s.brandPanel, compact && s.brandPanelCompact]}>
      <Animated.View style={[s.brandLine, { transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }]}><BillPayLogo size="medium" light tagline /></Animated.View>
      <View style={s.brandCopy}><Text style={s.brandEyebrow}>FINANCIAL CLARITY, BUILT AROUND YOU</Text><Text style={s.brandHeadline}>More confidence in every money decision.</Text><Text style={s.brandDescription}>A thoughtful way to keep your bills, recurring payments and savings goals together.</Text></View>
      {!compact && <View style={s.brandFoot}><View style={s.brandFootIcon}><Icon name="ShieldCheck" size={17} color={c.accent} /></View><Text style={s.brandFootText}>Your password is securely hashed. Your account data stays private.</Text></View>}
      <Animated.View style={[s.brandCircleOne, { transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, -11] }) }] }]} />
      <Animated.View style={[s.brandCircleTwo, { transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, 8] }) }] }]} />
      {!compact && <Animated.View style={[s.floatingMark, { transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, -9] }) }, { rotate: motion.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-4deg'] }) }] }]}><BillPayMark size={54} /></Animated.View>}
    </View>
    <ScrollView contentContainerStyle={[s.formPanel, compact && s.formPanelCompact]} keyboardShouldPersistTaps="handled">
      {onBackToLanding && <Pressable accessibilityRole="button" onPress={onBackToLanding} style={s.backHome}><Text style={s.backHomeText}>← BillPay home</Text></Pressable>}
      <Text style={s.formEyebrow}>BILLPAY ACCOUNT</Text><Text style={s.title}>{title}</Text>
      <Text style={s.subtitle}>{mode === 'reset' ? 'Set a new password to regain access to your account.' : mode === 'forgot' ? 'Enter your account email and we will help you get back in.' : 'Sign in to see your financial overview.'}</Text>
      {mode === 'register' && <TextField label="FULL NAME" value={fullName} onChangeText={setFullName} placeholder="Your full name" autoCapitalize="words" maxLength={100} />}
      {mode !== 'reset' && <TextField label="EMAIL ADDRESS" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" maxLength={150} />}
      {(mode === 'login' || mode === 'register' || mode === 'reset') && <TextField label={mode === 'reset' ? 'NEW PASSWORD' : 'PASSWORD'} value={password} onChangeText={setPassword} placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'} secureTextEntry={!passwordVisible} maxLength={128} right={<Pressable onPress={() => setPasswordVisible(!passwordVisible)} accessibilityRole="button" accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'} style={s.eyeButton}><Icon name={passwordVisible ? 'EyeOff' : 'Eye'} size={16} color={c.muted} /></Pressable>} />}
      {validation ? <Text style={s.errorText}>{validation}</Text> : null}
      {error ? <Text style={s.errorText}>{error}</Text> : null}
      {notice ? <Text style={s.noticeText}>{notice}</Text> : null}
      <Button title={busy ? 'Please wait...' : mode === 'login' ? 'Sign in securely' : mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Save new password'} icon={mode === 'forgot' ? 'Mail' : mode === 'reset' ? 'LockKeyhole' : 'ArrowRight'} onPress={submit} loading={busy} disabled={mode === 'reset' && !resetToken} style={s.submitButton} />
      {resetUrl ? <Pressable onPress={() => { if (typeof window !== 'undefined') window.location.href = resetUrl; }} style={s.resetLinkBox}><Icon name="Mail" size={16} color={c.blue} /><Text style={s.resetLinkText}>Open the password reset link</Text><Icon name="ArrowUpRight" size={14} color={c.blue} /></Pressable> : null}
      {mode === 'login' && <><Pressable onPress={() => { setValidation(''); setMode('forgot'); }}><Text style={s.forgotLink}>Forgot password?</Text></Pressable><View style={s.switchRow}><Text style={s.switchCopy}>New to BillPay?</Text><Pressable onPress={() => { setValidation(''); setMode('register'); }}><Text style={s.switchLink}>Create an account</Text></Pressable></View></>}
      {mode !== 'login' && <View style={s.switchRow}><Text style={s.switchCopy}>{mode === 'register' ? 'Already have an account?' : 'Remembered your password?'}</Text><Pressable onPress={() => { setValidation(''); setMode('login'); }}><Text style={s.switchLink}>Back to sign in</Text></Pressable></View>}
      {mode === 'reset' && !resetToken && <Text style={s.errorText}>This reset link is missing or invalid. Request a new link.</Text>}
      <View style={s.formFoot}><Icon name="LockKeyhole" size={12} color={c.muted} /><Text style={s.formFootText}>Secure sign-in protected by BillPay</Text></View>
    </ScrollView>
  </View>;

  return <View style={s.authPage}>{compact ? <ScrollView contentContainerStyle={s.authScroll}>{main}</ScrollView> : main}</View>;
}

const s = StyleSheet.create({
  authPage: { flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center', padding: 22 },
  authScroll: { flexGrow: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  layout: { width: '100%', maxWidth: 1050, minHeight: 610, flexDirection: 'row', overflow: 'hidden', backgroundColor: c.white, borderRadius: 24, borderWidth: 1, borderColor: c.border, shadowColor: c.navy, shadowOpacity: 0.1, shadowRadius: 28, shadowOffset: { width: 0, height: 12 }, elevation: 3 },
  layoutCompact: { maxWidth: 540, minHeight: 0, flexDirection: 'column' },
  brandPanel: { width: '42%' as any, backgroundColor: c.navy, padding: 32, justifyContent: 'space-between', overflow: 'hidden', position: 'relative' },
  brandPanelCompact: { width: '100%' as any, minHeight: 220, padding: 22 },
  brandLine: { flexDirection: 'row', alignItems: 'center', gap: 9, zIndex: 2 }, floatingMark: { position: 'absolute', right: 34, bottom: 96, opacity: 0.92, zIndex: 1 },
  brandCopy: { maxWidth: 325, marginVertical: 26, zIndex: 2 }, brandEyebrow: { color: c.accent, fontFamily: mediumFontFamily, fontSize: 8, fontWeight: '800', letterSpacing: 1.15 }, brandHeadline: { color: c.white, fontFamily: brandFontFamily, fontSize: 32, fontWeight: '800', lineHeight: 38, letterSpacing: -1, marginTop: 13 }, brandDescription: { color: '#B8C3D8', fontFamily: bodyFontFamily, fontSize: 12, lineHeight: 19, marginTop: 11 },
  brandFoot: { flexDirection: 'row', alignItems: 'center', gap: 9, zIndex: 1 }, brandFootIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#202F4A', alignItems: 'center', justifyContent: 'center' }, brandFootText: { color: '#A9B7CE', fontSize: 9, flex: 1, lineHeight: 14 }, brandCircleOne: { position: 'absolute', width: 250, height: 250, borderRadius: 125, right: -115, top: 105, borderWidth: 1, borderColor: '#283954' }, brandCircleTwo: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -83, top: 142, borderWidth: 1, borderColor: '#283954' },
  formPanel: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 46, paddingVertical: 40 }, formPanelCompact: { paddingHorizontal: 24, paddingVertical: 25 }, formEyebrow: { color: c.blue, fontFamily: mediumFontFamily, fontSize: 8, fontWeight: '900', letterSpacing: 1.2 }, title: { color: c.text, fontFamily: brandFontFamily, fontSize: 28, fontWeight: '800', letterSpacing: -0.9, marginTop: 9 }, subtitle: { color: c.muted, fontFamily: bodyFontFamily, fontSize: 11, lineHeight: 17, marginTop: 5, marginBottom: 13 }, eyeButton: { width: 32, height: 36, justifyContent: 'center', alignItems: 'center' }, submitButton: { marginTop: 5, minHeight: 46, borderRadius: radius.sm }, errorText: { color: c.danger, fontFamily: bodyFontFamily, fontSize: 10, lineHeight: 15, marginTop: 5 }, noticeText: { color: c.success, fontFamily: bodyFontFamily, fontSize: 10, lineHeight: 15, marginTop: 5 },
  forgotLink: { color: c.blue, fontSize: 10, textAlign: 'right', fontWeight: '700', marginTop: 13 }, switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 21 }, switchCopy: { color: c.muted, fontSize: 10 }, switchLink: { color: c.blue, fontSize: 10, fontWeight: '800' }, resetLinkBox: { minHeight: 41, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: c.border, backgroundColor: c.blueTint, borderRadius: radius.sm, marginTop: 12 }, resetLinkText: { color: c.blue, fontSize: 10, fontWeight: '800' }, formFoot: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 30 }, formFootText: { color: c.muted, fontSize: 8 },
  backHome: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 2, marginBottom: 12 }, backHomeText: { color: c.blue, fontSize: 10, fontWeight: '800' },
});
