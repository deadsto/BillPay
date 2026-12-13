import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NotificationItem, NotificationPreferences, UserProfile } from '../api';
import { Icon, IconName } from '../components/Icon';
import { Badge, Button, Card, EmptyState, IconButton, LoadingState, PageHeading, SearchField, SectionTitle } from '../components/ui';
import { colors as c, radius } from '../theme';

export function NotificationsScreen({ items, total, loadingMore, onLoadMore, onOpen, onDelete, onMarkAllRead, loading, compact }: {
  items: NotificationItem[]; total: number; loadingMore: boolean; onLoadMore: () => void;
  onOpen: (item: NotificationItem) => void; onDelete: (item: NotificationItem) => void;
  onMarkAllRead: () => void; loading: boolean; compact: boolean;
}) {
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const filters = ['All', 'Unread', 'bill', 'payment', 'subscription', 'savings'];
  const visible = useMemo(() => items.filter((item) => {
    const q = search.trim().toLowerCase();
    const filterMatch = filter === 'All' || (filter === 'Unread' ? !item.is_read : item.category === filter);
    return filterMatch && (!q || `${item.title} ${item.message} ${item.category}`.toLowerCase().includes(q));
  }), [items, filter, search]);
  const unread = items.filter((item) => !item.is_read).length;
  return <>
    <PageHeading eyebrow="ACCOUNT UPDATES" title="Notifications" subtitle="Your bills, payments, subscriptions and savings updates."
      action={unread ? <Button title="Mark all read" icon="Check" variant="secondary" onPress={onMarkAllRead} /> : undefined} />
    <View style={[s.summaryRow, compact && s.summaryRowCompact]}>
      <Metric icon="Bell" label="UPDATES" value={items.length} tint={c.blueTint} color={c.blue} />
      <Metric icon="Mail" label="UNREAD" value={unread} tint={c.warningTint} color={c.warning} />
      <Metric icon="CheckCircle2" label="READ" value={items.length - unread} tint={c.successTint} color={c.success} />
    </View>
    <Card style={s.notificationCard}>
      <SectionTitle tone="dark" title="Notification center" subtitle="Newest updates first" />
      <View style={s.controls}><SearchField value={search} onChangeText={setSearch} placeholder="Search notifications" />
        <View style={s.filterRow}>{filters.map((item) => <Pressable key={item} onPress={() => setFilter(item)} style={[s.filterChip, filter === item && s.filterChipActive]}><Text style={[s.filterText, filter === item && s.filterTextActive]}>{item[0].toUpperCase() + item.slice(1)}</Text></Pressable>)}</View>
      </View>
      {loading && !items.length ? <LoadingState label="Loading notifications..." /> : visible.length ? <>{visible.map((item) => {
        const icon: IconName = item.category === 'bill' ? 'ReceiptText' : item.category === 'payment' ? 'ArrowLeftRight' : item.category === 'subscription' ? 'RefreshCw' : 'Target';
        const tone = item.notification_type.includes('overdue') || item.notification_type.includes('failed') ? 'danger' : item.category === 'savings' ? 'success' : item.category === 'subscription' ? 'info' : 'warning';
        const iconColor = tone === 'danger' ? c.danger : tone === 'success' ? c.success : tone === 'info' ? c.blue : c.warning;
        return <View key={item.id} style={[s.notificationRow, !item.is_read && s.notificationUnread]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.title} notification`} onPress={() => onOpen(item)} style={({ pressed }) => [s.notificationContent, pressed && s.notificationPressed]}>
            <View style={[s.notificationIcon, { backgroundColor: tone === 'danger' ? c.dangerTint : tone === 'success' ? c.successTint : tone === 'info' ? c.blueTint : c.warningTint }]}><Icon name={icon} size={17} color={iconColor} /></View>
            <View style={s.notificationMain}><View style={s.titleRow}><Text style={s.notificationTitle}>{item.title}</Text>{!item.is_read && <View style={s.unreadDot} />}</View>
              <Text style={s.notificationMessage}>{item.message}</Text>
              <Text style={s.notificationMeta}>{item.category}  ·  {new Date(item.created_at || item.date).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text>
            </View>
          </Pressable>
          <View style={s.notificationActions}><Badge label={item.category} tone={tone as any} /><IconButton icon="X" label={`Delete ${item.title}`} onPress={() => onDelete(item)} /></View>
        </View>;
      })}{items.length < total && <View style={s.loadMore}><Button title={loadingMore ? 'Loading...' : `Load more (${items.length} of ${total})`} icon="ChevronDown" variant="secondary" loading={loadingMore} onPress={onLoadMore} /></View>}</> : <EmptyState tone="dark" icon="CheckCircle2" title={items.length ? 'No matching notifications' : 'You are all caught up'} description={items.length ? 'Try a different category or search.' : 'Bill reminders, payment updates and savings milestones will appear here.'} />}
    </Card>
  </>;
}

function Metric({ icon, label, value, tint, color }: { icon: IconName; label: string; value: number; tint: string; color: string }) {
  return <Card style={s.summaryCard}><View style={[s.summaryIcon, { backgroundColor: tint }]}><Icon name={icon} size={17} color={color} /></View><Text style={s.summaryLabel}>{label}</Text><Text style={s.summaryValue}>{value}</Text></Card>;
}

export function ProfileScreen({ profile, loading, preferences, onSavePreferences, onSignOut }: {
  profile: UserProfile | null; loading: boolean; preferences: NotificationPreferences | null;
  onSavePreferences: (preferences: NotificationPreferences) => void; onSignOut: () => void;
}) {
  const initials = profile?.full_name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'BP';
  const options: { key: keyof NotificationPreferences; title: string; description: string }[] = [
    { key: 'bill_reminders', title: 'Bill reminders', description: 'Email and in-app alerts 1 day before, on the due date and when overdue' },
    { key: 'subscription_alerts', title: 'Subscription alerts', description: 'Renewal reminders 3 days before, 1 day before and on the renewal date' },
    { key: 'payment_updates', title: 'Payment updates', description: 'Payment status and transaction references' },
    { key: 'savings_milestones', title: 'Savings milestones', description: 'Goal progress and deadlines' },
    { key: 'email_enabled', title: 'Email notifications', description: 'Turn on to receive bill reminders by email. Bills due tomorrow are emailed as soon as you add them.' },
    { key: 'push_enabled', title: 'Push notifications', description: 'Delivery needs Expo device registration and credentials' },
  ];
  const timezoneOptions = [
    { value: 'Asia/Kolkata', label: 'India (IST)' },
    { value: 'UTC', label: 'UTC' },
    { value: 'Europe/London', label: 'UK' },
    { value: 'America/New_York', label: 'US Eastern' },
  ];
  return <>
    <PageHeading eyebrow="YOUR ACCOUNT" title="Profile and settings" subtitle="Manage your account details and security." />
    <Card style={s.profileCard}>
      <View style={s.profileHero}><View style={s.profileAvatar}><Text style={s.profileInitials}>{initials}</Text></View><View style={{ flex: 1 }}><Text style={s.profileName}>{loading ? 'Loading profile...' : profile?.full_name || 'BillPay user'}</Text><Text style={s.profileEmail}>{profile?.email || 'Profile details are not available'}</Text></View><Badge label={profile?.is_active ? 'Active account' : 'Inactive'} tone={profile?.is_active ? 'success' : 'warning'} icon="ShieldCheck" /></View>
      <View style={s.profileDetails}><ProfileDetail icon="UserRound" label="FULL NAME" value={profile?.full_name || 'Unavailable'} /><ProfileDetail icon="Mail" label="EMAIL ADDRESS" value={profile?.email || 'Unavailable'} /><ProfileDetail icon="LockKeyhole" label="PASSWORD SECURITY" value="Your password is securely hashed." /></View>
      <View style={s.signoutRow}><View style={{ flex: 1 }}><Text style={s.signoutTitle}>Sign out of BillPay</Text><Text style={s.signoutDescription}>You can sign in again at any time.</Text></View><Button title="Sign out" icon="LogOut" variant="secondary" onPress={onSignOut} /></View>
    </Card>
    <Card style={s.securityCard}><View style={s.securityIcon}><Icon name="ShieldCheck" size={18} color={c.success} /></View><View style={{ flex: 1 }}><Text style={s.securityTitle}>Your account is private</Text><Text style={s.securityText}>Financial data is scoped to your account. BillPay never displays your password.</Text></View></Card>
    {preferences && <Card style={s.preferencesCard}>
      <SectionTitle title="Notification preferences" subtitle="Choose the account updates you want to receive." />
      {options.map(({ key, title, description }) => <Pressable key={key} accessibilityRole="switch" accessibilityState={{ checked: Boolean(preferences[key]) }} onPress={() => onSavePreferences({ ...preferences, [key]: !preferences[key] })} style={s.preferenceRow}>
        <View style={{ flex: 1 }}><Text style={s.preferenceTitle}>{title}</Text><Text style={s.preferenceDescription}>{description}</Text></View>
        <View style={[s.preferenceSwitch, preferences[key] && s.preferenceSwitchOn]}><View style={[s.preferenceKnob, preferences[key] && s.preferenceKnobOn]} /></View>
      </Pressable>)}
      <View style={s.timezoneBlock}>
        <Text style={s.preferenceTitle}>Reminder time zone</Text>
        <Text style={s.preferenceDescription}>Bill and renewal reminders use this local time zone.</Text>
        <View style={s.timezoneChoices}>{timezoneOptions.map((zone) => {
          const selected = preferences.timezone === zone.value;
          return <Pressable key={zone.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => onSavePreferences({ ...preferences, timezone: zone.value })} style={[s.timezoneChip, selected && s.timezoneChipSelected]}>
            <Text style={[s.timezoneChipText, selected && s.timezoneChipTextSelected]}>{zone.label}</Text>
          </Pressable>;
        })}</View>
      </View>
    </Card>}
  </>;
}

function ProfileDetail({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return <View style={s.detailRow}><View style={s.detailIcon}><Icon name={icon} size={16} color={c.blue} /></View><View style={{ flex: 1 }}><Text style={s.detailLabel}>{label}</Text><Text style={s.detailValue}>{value}</Text></View></View>;
}

const s = StyleSheet.create({
  summaryRow: { flexDirection: 'row', gap: 11, marginBottom: 14 }, summaryRowCompact: { flexWrap: 'wrap' }, summaryCard: { flex: 1, minWidth: 120, padding: 14, backgroundColor: '#202020', borderColor: '#202020' }, summaryIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, summaryLabel: { color: '#BDBDBD', fontSize: 8, letterSpacing: 0.7, fontWeight: '800', marginTop: 10 }, summaryValue: { color: c.white, fontSize: 19, fontWeight: '800', marginTop: 3 },
  notificationCard: { padding: 18, backgroundColor: '#202020', borderColor: '#202020' }, controls: { gap: 9, marginBottom: 8 }, filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, filterChip: { borderRadius: radius.pill, borderWidth: 1, borderColor: '#454545', backgroundColor: '#2B2B2B', paddingHorizontal: 10, paddingVertical: 7 }, filterChipActive: { borderColor: c.blue, backgroundColor: c.blue }, filterText: { color: '#D0D0D0', fontSize: 8, fontWeight: '700', textTransform: 'capitalize' }, filterTextActive: { color: c.white }, loadMore: { alignItems: 'center', paddingTop: 12 },
  notificationRow: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 11, borderTopWidth: 1, borderColor: '#3D3D3D', paddingVertical: 11, paddingHorizontal: 8, borderRadius: 10 }, notificationUnread: { backgroundColor: '#2C2B43' }, notificationContent: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 11 }, notificationPressed: { opacity: 0.75 }, notificationIcon: { width: 39, height: 39, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, notificationMain: { flex: 1, minWidth: 0 }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 }, notificationTitle: { color: c.white, fontSize: 11, fontWeight: '800' }, notificationMessage: { color: '#D0D0D0', fontSize: 10, lineHeight: 15, marginTop: 3 }, notificationMeta: { color: '#AFAFAF', fontSize: 9, marginTop: 5, textTransform: 'capitalize' }, notificationActions: { alignItems: 'flex-end', gap: 5 }, unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.blue },
  profileCard: { maxWidth: 800, width: '100%', padding: 0, overflow: 'hidden', backgroundColor: '#202020', borderColor: '#202020' }, profileHero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20, backgroundColor: '#292929', borderBottomWidth: 1, borderColor: '#3D3D3D' }, profileAvatar: { width: 56, height: 56, borderRadius: 19, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' }, profileInitials: { color: c.white, fontSize: 17, fontWeight: '800' }, profileName: { color: c.white, fontSize: 16, fontWeight: '800' }, profileEmail: { color: '#BDBDBD', fontSize: 10, marginTop: 4 }, profileDetails: { paddingHorizontal: 20 }, detailRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 65, borderBottomWidth: 1, borderColor: '#3D3D3D' }, detailIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center' }, detailLabel: { color: '#AFAFAF', fontSize: 8, fontWeight: '800', letterSpacing: 0.6 }, detailValue: { color: c.white, fontSize: 11, fontWeight: '600', marginTop: 4 },
  signoutRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20 }, signoutTitle: { color: c.white, fontSize: 11, fontWeight: '800' }, signoutDescription: { color: '#BDBDBD', fontSize: 9, marginTop: 3 }, securityCard: { maxWidth: 800, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, backgroundColor: '#202020', borderColor: '#202020' }, securityIcon: { width: 37, height: 37, borderRadius: 12, backgroundColor: c.white, alignItems: 'center', justifyContent: 'center' }, securityTitle: { color: '#74D7B1', fontSize: 11, fontWeight: '800' }, securityText: { color: '#BDBDBD', fontSize: 9, lineHeight: 15, marginTop: 4 },
  preferencesCard: { maxWidth: 800, width: '100%', marginTop: 14, padding: 18, backgroundColor: '#202020', borderColor: '#202020' }, preferenceRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 15, borderTopWidth: 1, borderColor: '#3D3D3D', paddingVertical: 9 }, preferenceTitle: { color: c.white, fontSize: 11, fontWeight: '800' }, preferenceDescription: { color: '#BDBDBD', fontSize: 9, marginTop: 3 }, preferenceSwitch: { width: 42, height: 24, borderRadius: 12, backgroundColor: '#555555', padding: 3, justifyContent: 'center' }, preferenceSwitchOn: { backgroundColor: c.success }, preferenceKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: c.white }, preferenceKnobOn: { alignSelf: 'flex-end' }, timezoneBlock: { borderTopWidth: 1, borderColor: '#3D3D3D', paddingTop: 15, marginTop: 10 }, timezoneChip: { borderWidth: 1, borderColor: '#454545', backgroundColor: '#2B2B2B', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 }, timezoneChipSelected: { borderColor: c.blue, backgroundColor: c.blue }, timezoneChipText: { color: '#D0D0D0', fontSize: 9, fontWeight: '700' }, timezoneChipTextSelected: { color: c.white }, timezoneChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
});
