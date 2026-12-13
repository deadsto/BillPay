import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon, IconName } from './Icon';
import { bodyFontFamily, brandFontFamily, mediumFontFamily } from './BillPayLogo';
import { colors as c, radius, space } from '../theme';

export function Card({ children, style, onPress }: any) {
  const content = <View style={[u.card, style]}>{children}</View>;
  return onPress ? <Pressable onPress={onPress} style={({ pressed }) => pressed ? u.cardPressed : undefined}>{content}</Pressable> : content;
}

export function Button({ title, onPress, icon, variant = 'primary', disabled = false, loading = false, style }: {
  title: string; onPress: () => void; icon?: IconName;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; disabled?: boolean; loading?: boolean; style?: any;
}) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable accessibilityRole="button" disabled={disabled || loading} onPress={onPress}
      style={({ pressed }) => [u.button, isPrimary && u.buttonPrimary, variant === 'secondary' && u.buttonSecondary, variant === 'ghost' && u.buttonGhost, variant === 'danger' && u.buttonDanger, (disabled || loading) && u.disabled, pressed && !(disabled || loading) && u.pressed, style]}>
      {loading ? <ActivityIndicator size="small" color={isPrimary ? c.white : c.blue} /> : icon ? <Icon name={icon} size={16} color={isPrimary ? c.white : variant === 'danger' ? c.danger : c.blue} /> : null}
      <Text style={[u.buttonText, isPrimary && u.buttonTextPrimary, variant === 'danger' && u.buttonTextDanger]}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color = c.muted }: { icon: IconName; onPress: () => void; label: string; color?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [u.iconButton, pressed && u.pressed]}><Icon name={icon} size={17} color={color} /></Pressable>;
}

export function TextField({ label, value, onChangeText, placeholder, error, right, keyboardType, secureTextEntry, multiline, autoCapitalize = 'none', onSubmitEditing, maxLength }: any) {
  return (
    <View style={u.fieldWrap}>
      {label ? <Text style={u.fieldLabel}>{label}</Text> : null}
      <View style={[u.fieldBox, error && u.fieldError, multiline && u.multilineBox]}>
        <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.faint}
          keyboardType={keyboardType} secureTextEntry={secureTextEntry} multiline={multiline}
          autoCapitalize={autoCapitalize} onSubmitEditing={onSubmitEditing} maxLength={maxLength}
          style={[u.input, multiline && u.multilineInput]} accessibilityLabel={label || placeholder} />
        {right}
      </View>
      {error ? <Text style={u.fieldErrorText}>{error}</Text> : null}
    </View>
  );
}

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral'; icon?: IconName }) {
  const toneStyle = tone === 'success' ? u.badgeSuccess : tone === 'warning' ? u.badgeWarning : tone === 'danger' ? u.badgeDanger : tone === 'info' ? u.badgeInfo : u.badgeNeutral;
  const textTone = tone === 'success' ? u.badgeTextSuccess : tone === 'warning' ? u.badgeTextWarning : tone === 'danger' ? u.badgeTextDanger : tone === 'info' ? u.badgeTextInfo : u.badgeTextNeutral;
  const iconColor = tone === 'success' ? c.success : tone === 'warning' ? c.warning : tone === 'danger' ? c.danger : tone === 'info' ? c.blue : c.muted;
  return <View style={[u.badge, toneStyle]}>{icon ? <Icon name={icon} size={12} color={iconColor} /> : null}<Text style={[u.badgeText, textTone]}>{label}</Text></View>;
}

export function SectionTitle({ title, subtitle, action, tone = 'light' }: { title: string; subtitle?: string; action?: React.ReactNode; tone?: 'light' | 'dark' }) {
  return <View style={u.sectionHead}><View style={{ flex: 1 }}><Text style={[u.sectionTitle, tone === 'dark' && u.sectionTitleDark]}>{title}</Text>{subtitle ? <Text style={[u.sectionSubtitle, tone === 'dark' && u.sectionSubtitleDark]}>{subtitle}</Text> : null}</View>{action}</View>;
}

export function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle?: string; action?: React.ReactNode }) {
  return <View style={u.pageHead}><View style={{ flex: 1 }}><Text style={u.eyebrow}>{eyebrow}</Text><Text style={u.pageTitle}>{title}</Text>{subtitle ? <Text style={u.pageSubtitle}>{subtitle}</Text> : null}</View>{action}</View>;
}

export function EmptyState({ icon = 'ReceiptText', title, description, action, tone = 'light' }: { icon?: IconName; title: string; description: string; action?: React.ReactNode; tone?: 'light' | 'dark' }) {
  return <View style={u.empty}><View style={u.emptyIcon}><Icon name={icon} size={20} color={c.blue} /></View><Text style={[u.emptyTitle, tone === 'dark' && u.emptyTitleDark]}>{title}</Text><Text style={[u.emptyText, tone === 'dark' && u.emptyTextDark]}>{description}</Text>{action}</View>;
}

export function LoadingState({ label = 'Loading your data...' }: { label?: string }) {
  return <View style={u.loading}><ActivityIndicator color={c.blue} /><Text style={u.loadingText}>{label}</Text></View>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <View style={u.errorBox}><View style={u.errorIcon}><Icon name="CircleAlert" size={18} color={c.danger} /></View><Text style={u.errorText}>{message}</Text><Pressable onPress={onRetry}><Text style={u.retry}>Retry</Text></Pressable></View>;
}

export function IconTile({ icon, tint = c.blueTint, color = c.blue, size = 42 }: { icon: IconName; tint?: string; color?: string; size?: number }) {
  return <View style={[u.iconTile, { width: size, height: size, backgroundColor: tint }]}><Icon name={icon} size={18} color={color} /></View>;
}

export function SearchField({ value, onChangeText, placeholder }: { value: string; onChangeText: (v: string) => void; placeholder: string }) {
  return <View style={u.searchBox}><Icon name="Search" size={16} color={c.muted} /><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.faint} style={u.searchInput} accessibilityLabel={placeholder} />{value ? <Pressable onPress={() => onChangeText('')} accessibilityLabel="Clear search"><Icon name="X" size={15} color={c.muted} /></Pressable> : null}</View>;
}

const u = StyleSheet.create({
  card: { backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: radius.lg, padding: space.xl, shadowColor: c.navy, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.035, shadowRadius: 14, elevation: 1 },
  cardPressed: { opacity: 0.97 },
  button: { minHeight: 42, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, borderRadius: radius.sm, paddingHorizontal: space.lg, paddingVertical: 10, backgroundColor: c.white, borderColor: c.border, borderWidth: 1 },
  buttonPrimary: { backgroundColor: c.blue, borderColor: c.blue }, buttonSecondary: { backgroundColor: c.blueTint, borderColor: c.blueTint }, buttonGhost: { backgroundColor: 'transparent', borderColor: 'transparent' }, buttonDanger: { backgroundColor: c.dangerTint, borderColor: c.dangerTint },
  buttonText: { color: c.text, fontFamily: mediumFontFamily, fontSize: 12, fontWeight: '700' }, buttonTextPrimary: { color: c.white }, buttonTextDanger: { color: c.danger },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.76 },
  iconButton: { width: 36, height: 36, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', backgroundColor: c.white },
  fieldWrap: { marginBottom: space.md }, fieldLabel: { color: c.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.5, marginBottom: 7 },
  fieldBox: { minHeight: 44, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: c.border, borderRadius: radius.sm, backgroundColor: c.white, paddingHorizontal: 12 }, fieldError: { borderColor: c.danger }, multilineBox: { alignItems: 'flex-start', paddingVertical: 10 },
  input: { flex: 1, minWidth: 0, paddingVertical: 10, color: c.text, fontFamily: bodyFontFamily, fontSize: 13, outlineStyle: 'none' as any }, multilineInput: { minHeight: 86, textAlignVertical: 'top' },
  fieldErrorText: { color: c.danger, fontSize: 10, marginTop: 5 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5 },
  badgeSuccess: { backgroundColor: c.successTint }, badgeWarning: { backgroundColor: c.warningTint }, badgeDanger: { backgroundColor: c.dangerTint }, badgeInfo: { backgroundColor: c.blueTint }, badgeNeutral: { backgroundColor: c.background },
  badgeText: { fontFamily: mediumFontFamily, fontSize: 9, fontWeight: '700', textTransform: 'capitalize' }, badgeTextSuccess: { color: c.success }, badgeTextWarning: { color: c.warning }, badgeTextDanger: { color: c.danger }, badgeTextInfo: { color: c.blue }, badgeTextNeutral: { color: c.muted },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: space.lg }, sectionTitle: { color: c.text, fontFamily: brandFontFamily, fontWeight: '800', fontSize: 15, letterSpacing: -0.2 }, sectionTitleDark: { color: c.white }, sectionSubtitle: { color: c.muted, fontFamily: bodyFontFamily, fontSize: 11, marginTop: 4 }, sectionSubtitleDark: { color: '#BDBDBD' },
  pageHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: 22, marginBottom: 20, borderRadius: 19, backgroundColor: '#202020' }, eyebrow: { fontFamily: mediumFontFamily, fontSize: 9, color: c.accent, fontWeight: '800', letterSpacing: 1.2 }, pageTitle: { color: c.white, fontFamily: brandFontFamily, fontSize: 27, fontWeight: '800', letterSpacing: -0.8, marginTop: 6 }, pageSubtitle: { color: '#BDBDBD', fontFamily: bodyFontFamily, fontSize: 11, marginTop: 5, lineHeight: 18 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 30, paddingHorizontal: 15 }, emptyIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center' }, emptyTitle: { color: c.text, fontFamily: brandFontFamily, fontSize: 13, fontWeight: '800', marginTop: 12 }, emptyTitleDark: { color: c.white }, emptyText: { maxWidth: 280, color: c.muted, fontFamily: bodyFontFamily, fontSize: 11, textAlign: 'center', lineHeight: 17, marginTop: 5 }, emptyTextDark: { color: '#BDBDBD' },
  loading: { minHeight: 125, justifyContent: 'center', alignItems: 'center', gap: 10 }, loadingText: { color: c.muted, fontSize: 11 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, padding: 12, backgroundColor: c.dangerTint }, errorIcon: { width: 29, height: 29, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.white }, errorText: { flex: 1, color: '#8F3D44', fontSize: 11, lineHeight: 16 }, retry: { color: c.danger, fontSize: 10, fontWeight: '800', padding: 5 },
  iconTile: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  searchBox: { minHeight: 41, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, backgroundColor: c.white, borderWidth: 1, borderColor: c.border, borderRadius: radius.sm }, searchInput: { flex: 1, minWidth: 0, color: c.text, paddingVertical: 8, fontSize: 11, outlineStyle: 'none' as any },
});
