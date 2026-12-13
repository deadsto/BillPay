import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { BillPayLogo } from './src/components/BillPayLogo';
import { FloatingAssistant } from './src/components/FloatingAssistant';
import {
  Bill, ChatMessage, DashboardData, Goal, NotificationItem, Payment,
  PaymentSummary, Subscription, SubscriptionOverview, UserProfile, NotificationPreferences,
  api,
} from './src/api';
import { getItem, removeItem, setItem } from './src/storage';
import { Icon, IconName } from './src/components/Icon';
import { Button, ErrorState, LoadingState } from './src/components/ui';
import { colors as c, radius } from './src/theme';
import { requestExpoPushToken } from './src/push';
import { AuthMode, AuthScreen } from './src/screens/AuthScreen';
import { LandingScreen } from './src/screens/LandingScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { BillFormModal, BillsScreen } from './src/screens/BillsScreen';
import { PaymentsScreen } from './src/screens/PaymentsScreen';
import { SubscriptionFormModal, SubscriptionsScreen } from './src/screens/SubscriptionsScreen';
import { GoalFormModal, SavingsGoalsScreen } from './src/screens/SavingsGoalsScreen';
import { AssistantScreen } from './src/screens/AssistantScreen';
import { NotificationsScreen, ProfileScreen } from './src/screens/NotificationsProfileScreen';

type Screen = 'Overview' | 'Bills' | 'Payments' | 'Subscriptions' | 'Savings goals' | 'AI assistant' | 'Notifications' | 'Settings';
const navItems: { name: Screen; label: string; icon: IconName }[] = [
  { name: 'Overview', label: 'Overview', icon: 'LayoutDashboard' },
  { name: 'Bills', label: 'Bills', icon: 'ReceiptText' },
  { name: 'Payments', label: 'Payments', icon: 'ArrowLeftRight' },
  { name: 'Subscriptions', label: 'Subscriptions', icon: 'RefreshCw' },
  { name: 'Savings goals', label: 'Savings goals', icon: 'Target' },
  { name: 'AI assistant', label: 'AI assistant', icon: 'Sparkles' },
  { name: 'Notifications', label: 'Notifications', icon: 'Bell' },
  { name: 'Settings', label: 'Profile & settings', icon: 'Settings2' },
];

type BillInput = Pick<Bill, 'bill_name' | 'bill_type' | 'provider' | 'amount' | 'due_date' | 'recurrence'>;
type SubscriptionInput = Pick<Subscription, 'service_name' | 'category' | 'amount' | 'billing_cycle' | 'next_billing_date' | 'is_active'>;
type GoalInput = Pick<Goal, 'goal_name' | 'target_amount' | 'saved_amount' | 'target_date'>;

export default function App() {
  useFonts({
    BillPayPoppinsRegular: require('./assets/fonts/Poppins-Regular.ttf'),
    BillPayPoppinsSemiBold: require('./assets/fonts/Poppins-SemiBold.ttf'),
    BillPayPoppinsExtraBold: require('./assets/fonts/Poppins-ExtraBold.ttf'),
  });
  const { width } = useWindowDimensions();
  const compact = width < 900;
  const narrow = width >= 900 && width < 1180;

  const [token, setToken] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>('Overview');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [loadingScreen, setLoadingScreen] = useState<Screen | null>(null);
  const [saving, setSaving] = useState(false);
  const [payingBillId, setPayingBillId] = useState<number | null>(null);
  const [loadError, setLoadError] = useState('');
  const requestId = useRef(0);

  const [authMode, setAuthMode] = useState<AuthMode>(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('reset_token') ? 'reset' : 'login');
  const [showAuth, setShowAuth] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('reset_token'));
  const [resetToken, setResetToken] = useState<string | null>(() => typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('reset_token') : null);
  const [resetUrl, setResetUrl] = useState('');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummary | null>(null);
  const [subscriptionOverview, setSubscriptionOverview] = useState<SubscriptionOverview | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationTotal, setNotificationTotal] = useState(0);
  const [notificationsLoadingMore, setNotificationsLoadingMore] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences | null>(null);
  const [pushDeviceHash, setPushDeviceHash] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantError, setAssistantError] = useState('');
  const [dashboardInsight, setDashboardInsight] = useState('');
  const [dashboardInsightLoading, setDashboardInsightLoading] = useState(false);
  const [dashboardInsightError, setDashboardInsightError] = useState('');
  const [pendingQuestion, setPendingQuestion] = useState('');

  const [billModalOpen, setBillModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [editingSubscription, setEditingSubscription] = useState<Subscription | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) return;
    const id = ++requestId.current;
    const requestedScreen = screen;
    setLoadingScreen(requestedScreen);
    setLoadError('');
    try {
      if (requestedScreen === 'Overview') {
        const [summary, billRows, paymentRows, subSummary, goalRows, account, unread] = await Promise.all([
          api<DashboardData>('/api/v1/dashboard'),
          api<Bill[]>('/bills/'),
          api<Payment[]>('/payments/history'),
          api<SubscriptionOverview>('/subscriptions/'),
          api<Goal[]>('/savings-goals/'),
          api<UserProfile>('/auth/me'),
          api<{ count: number }>('/notifications/unread-count').catch(() => ({ count: 0 })),
        ]);
        if (id !== requestId.current) return;
        setDashboard(summary); setBills(billRows); setPayments(paymentRows); setSubscriptionOverview(subSummary); setGoals(goalRows); setProfile(account); setUnreadCount(unread.count);
      } else if (requestedScreen === 'Bills') {
        const rows = await api<Bill[]>('/bills/');
        if (id === requestId.current) setBills(rows);
      } else if (requestedScreen === 'Payments') {
        const [rows, billRows, totals] = await Promise.all([
          api<Payment[]>('/payments/history'), api<Bill[]>('/bills/'), api<PaymentSummary>('/payments/summary'),
        ]);
        if (id !== requestId.current) return;
        setPayments(rows); setBills(billRows); setPaymentSummary(totals);
      } else if (requestedScreen === 'Subscriptions') {
        const result = await api<SubscriptionOverview>('/subscriptions/');
        if (id === requestId.current) setSubscriptionOverview(result);
      } else if (requestedScreen === 'Savings goals') {
        const rows = await api<Goal[]>('/savings-goals/');
        if (id === requestId.current) setGoals(rows);
      } else if (requestedScreen === 'Notifications') {
        const [result, unread] = await Promise.all([
          api<{ items: NotificationItem[]; total: number }>('/notifications?limit=100'), api<{ count: number }>('/notifications/unread-count'),
        ]);
        if (id === requestId.current) { setNotifications(result.items); setNotificationTotal(result.total); setUnreadCount(unread.count); }
      } else if (requestedScreen === 'Settings') {
        const [result, preferences] = await Promise.all([
          api<UserProfile>('/auth/me'), api<NotificationPreferences>('/notification-preferences'),
        ]);
        if (id === requestId.current) { setProfile(result); setNotificationPreferences(preferences); }
      }
    } catch (error: any) {
      if (id === requestId.current) setLoadError(error.message || 'Unable to load your account data.');
    } finally {
      if (id === requestId.current) setLoadingScreen(null);
    }
  }, [token, screen]);

  useEffect(() => {
    const onForeground = () => { void refresh(); };
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') onForeground();
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('focus', onForeground);
    return () => {
      appState.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.removeEventListener('focus', onForeground);
    };
  }, [refresh]);

  useEffect(() => {
    const linkToken = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('reset_token') : null;
    if (!linkToken) return;
    setToken(null);
    setAuthMode('reset');
    setResetToken(linkToken);
    setShowAuth(true);
    void removeItem('billpay.token').catch(() => undefined);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (!token || Platform.OS === 'web') return;
    Notifications.setNotificationHandler({ handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true,
    }) });
    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const category = response.notification.request.content.data?.category;
      const destination: Record<string, Screen> = { bill: 'Bills', payment: 'Payments', subscription: 'Subscriptions', savings: 'Savings goals' };
      if (typeof category === 'string' && destination[category]) navigate(destination[category]);
    });
    return () => responseSubscription.remove();
  }, [token]);

  useEffect(() => {
    if (Platform.OS !== 'web') Notifications.setBadgeCountAsync(unreadCount).catch(() => undefined);
  }, [unreadCount]);

  useEffect(() => {
    if (!token) return;
    const poll = async () => {
      try {
        const unread = await api<{ count: number }>('/notifications/unread-count');
        setUnreadCount(unread.count);
        if (screen === 'Notifications') {
          const result = await api<{ items: NotificationItem[]; total: number }>('/notifications?limit=100');
          setNotifications(result.items); setNotificationTotal(result.total);
        }
      } catch { /* Keep the last known notification state when the API is temporarily offline. */ }
    };
    const timer = setInterval(poll, 60_000);
    return () => clearInterval(timer);
  }, [token, screen]);

  useEffect(() => {
    if (!token || Platform.OS === 'web' || !notificationPreferences?.push_enabled) return;
    const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || undefined;
    requestExpoPushToken().then(async ({ token: expoToken, platform }) => {
      const response: any = await api('/push-devices', { method: 'POST', body: JSON.stringify({ expo_push_token: expoToken, platform }) });
      if (response.token_hash) { setPushDeviceHash(response.token_hash); await setItem('billpay.push-token-hash', response.token_hash); }
    }).catch((error) => console.warn('Could not register this device for BillPay push notifications.', error));
    const listener = Notifications.addPushTokenListener(async (deviceToken) => {
      try {
        const expoToken = await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken: deviceToken });
        const response: any = await api('/push-devices', { method: 'POST', body: JSON.stringify({ expo_push_token: expoToken.data, platform: Platform.OS }) });
        if (response.token_hash) { setPushDeviceHash(response.token_hash); await setItem('billpay.push-token-hash', response.token_hash); }
      } catch (error) { console.warn('Could not refresh the BillPay push token.', error); }
    });
    return () => listener.remove();
  }, [token, notificationPreferences?.push_enabled]);

  async function authenticate() {
    setSaving(true); setAuthError(''); setAuthNotice('');
    try {
      if (authMode === 'register') await api('/auth/register', { method: 'POST', body: JSON.stringify({ full_name: fullName, email, password }) });
      const result: any = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      await setItem('billpay.token', result.access_token);
      setToken(result.access_token);
    } catch (error: any) { setAuthError(error.message || 'Unable to sign in.'); }
    finally { setSaving(false); }
  }

  async function requestPasswordReset() {
    setSaving(true); setAuthError(''); setAuthNotice(''); setResetUrl('');
    try {
      const result: any = await api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
      setAuthNotice(result.message); if (result.reset_url) setResetUrl(result.reset_url);
    } catch (error: any) { setAuthError(error.message || 'Unable to request a password reset.'); }
    finally { setSaving(false); }
  }

  async function resetPassword() {
    if (!resetToken) return;
    setSaving(true); setAuthError(''); setAuthNotice('');
    try {
      const result: any = await api('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token: resetToken, new_password: password }) });
      setAuthNotice(result.message); setPassword(''); setResetToken(null); setAuthMode('login');
      if (typeof window !== 'undefined') window.history.replaceState({}, '', window.location.pathname);
    } catch (error: any) { setAuthError(error.message || 'Unable to reset your password.'); }
    finally { setSaving(false); }
  }

  async function saveBill(values: BillInput, id?: number) {
    setSaving(true); setLoadError('');
    try {
      await api(id ? `/bills/${id}` : '/bills/', { method: id ? 'PUT' : 'POST', body: JSON.stringify(values) });
      setBillModalOpen(false); setEditingBill(null); await refresh();
    } catch (error) { throw error; }
    finally { setSaving(false); }
  }

  async function saveSubscription(values: SubscriptionInput, id?: number) {
    setSaving(true); setLoadError('');
    try {
      await api(id ? `/subscriptions/${id}` : '/subscriptions/', { method: id ? 'PUT' : 'POST', body: JSON.stringify(values) });
      setSubscriptionModalOpen(false); setEditingSubscription(null); await refresh();
    } catch (error) { throw error; }
    finally { setSaving(false); }
  }

  async function saveGoal(values: GoalInput) {
    setSaving(true); setLoadError('');
    try {
      await api('/savings-goals/', { method: 'POST', body: JSON.stringify(values) });
      setGoalModalOpen(false); await refresh();
    } catch (error) { throw error; }
    finally { setSaving(false); }
  }

  async function contribute(goal: Goal, amount: number) {
    setSaving(true); setLoadError('');
    try {
      await api(`/savings-goals/${goal.id}/contributions`, { method: 'POST', body: JSON.stringify({ amount }) });
      await refresh();
    } catch (error) { throw error; }
    finally { setSaving(false); }
  }

  async function payBill(bill: Bill) {
    setPayingBillId(bill.id); setLoadError('');
    try {
      const storageKey = `billpay.payment-key.${bill.id}`;
      let idempotencyKey = await getItem(storageKey);
      if (!idempotencyKey) {
        idempotencyKey = `bill-${bill.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        await setItem(storageKey, idempotencyKey);
      }
      const result: any = await api('/payments/', { method: 'POST', body: JSON.stringify({ bill_id: bill.id, amount: bill.amount, payment_method: 'demo', idempotency_key: idempotencyKey }) });
      if (result.checkout_url) {
        await Linking.openURL(result.checkout_url);
        Alert.alert('Secure checkout opened', 'Complete your payment on Razorpay. BillPay will update the bill after the provider confirms payment.');
      }
      if (result.payment_status === 'successful') {
        await removeItem(storageKey);
        if (!result.checkout_url) Alert.alert('Demo payment successful', bill.recurrence && bill.recurrence !== 'none'
          ? 'Your next recurring bill is now in Pending with its next due date. No real money was transferred.'
          : 'The demo payment was simulated. No real money was transferred.');
      } else if (!result.checkout_url) Alert.alert('Payment request recorded', `Payment status: ${result.payment_status}. No real money was transferred.`);
      await refresh();
    } catch (error: any) { setLoadError(error.message || 'Unable to create payment request.'); }
    finally { setPayingBillId(null); }
  }

  async function sendAssistantMessage(message: string) {
    const trimmed = message.trim(); if (!trimmed || assistantLoading) return;
    setAssistantError(''); setAssistantLoading(true);
    const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: 'user', content: trimmed };
    setChatMessages((existing) => [...existing, userMessage]);
    try {
      const response = await api<{ answer: string; provider: string; tools_used: string[] }>('/ai/chat', { method: 'POST', body: JSON.stringify({ message: trimmed }) });
      setChatMessages((existing) => [...existing, { id: `assistant-${Date.now()}`, role: 'assistant', content: response.answer }]);
    } catch (error: any) { setAssistantError(error.message || 'The assistant could not answer right now. Please try again.'); }
    finally { setAssistantLoading(false); }
  }

  async function generateDashboardInsight() {
    setDashboardInsightLoading(true); setDashboardInsightError('');
    try {
      const result = await api<{ answer: string }>('/ai/chat', { method: 'POST', body: JSON.stringify({ message: 'Review my BillPay account data and give me one concise, practical financial insight about upcoming bills, recurring subscriptions, or savings goals.' }) });
      setDashboardInsight(result.answer);
    } catch (error: any) { setDashboardInsightError(error.message || 'Unable to generate an account insight right now.'); }
    finally { setDashboardInsightLoading(false); }
  }

  async function signOut() {
    try {
      const prefs = notificationPreferences || await api<NotificationPreferences>('/notification-preferences');
      if (prefs.push_enabled) await api('/notification-preferences', { method: 'PUT', body: JSON.stringify({ ...prefs, push_enabled: false }) });
      const deviceHash = pushDeviceHash || await getItem('billpay.push-token-hash');
      if (deviceHash) await api(`/push-devices/${deviceHash}`, { method: 'DELETE' });
    } catch (error) { console.warn('Could not unregister push notifications during sign out.', error); }
    await removeItem('billpay.push-token-hash'); setPushDeviceHash(null);
    await removeItem('billpay.token'); setToken(null); setProfile(null); setScreen('Overview'); setShowAuth(false);
  }

  async function markNotificationRead(item: NotificationItem) {
    try {
      if (!item.is_read) await api(`/notifications/${item.id}/read`, { method: 'PATCH' });
      setNotifications((rows) => rows.map((row) => row.id === item.id ? { ...row, is_read: true } : row));
      if (!item.is_read) setUnreadCount((count) => Math.max(0, count - 1));
      navigate(item.category === 'bill' ? 'Bills' : item.category === 'payment' ? 'Payments' : item.category === 'subscription' ? 'Subscriptions' : 'Savings goals');
    } catch (error: any) { setLoadError(error.message || 'Could not open this notification.'); }
  }

  async function markAllNotificationsRead() {
    try {
      await api('/notifications/read-all', { method: 'PATCH' });
      setNotifications((rows) => rows.map((row) => ({ ...row, is_read: true })));
      setUnreadCount(0);
    } catch (error: any) { setLoadError(error.message || 'Could not mark notifications as read.'); }
  }

  async function deleteNotification(item: NotificationItem) {
    try {
      await api(`/notifications/${item.id}`, { method: 'DELETE' });
      setNotifications((rows) => rows.filter((row) => row.id !== item.id));
      setNotificationTotal((count) => Math.max(0, count - 1));
      if (!item.is_read) setUnreadCount((count) => Math.max(0, count - 1));
    } catch (error: any) { setLoadError(error.message || 'Could not delete this notification.'); }
  }

  async function loadMoreNotifications() {
    if (notificationsLoadingMore || notifications.length >= notificationTotal) return;
    setNotificationsLoadingMore(true);
    try {
      const next = await api<{ items: NotificationItem[]; total: number }>(`/notifications?limit=100&offset=${notifications.length}`);
      setNotifications((rows) => [...rows, ...next.items]); setNotificationTotal(next.total);
    } catch (error: any) { setLoadError(error.message || 'Could not load more notifications.'); }
    finally { setNotificationsLoadingMore(false); }
  }

  async function saveNotificationPreferences(next: NotificationPreferences) {
    try {
      if (next.push_enabled && !notificationPreferences?.push_enabled) {
        const registration = await requestExpoPushToken();
        const response: any = await api('/push-devices', { method: 'POST', body: JSON.stringify({ expo_push_token: registration.token, platform: registration.platform }) });
        if (response.token_hash) { setPushDeviceHash(response.token_hash); await setItem('billpay.push-token-hash', response.token_hash); }
      }
      // `updated_at` is read-only response metadata; the API intentionally rejects
      // unknown fields on preference updates, so send only writable values.
      const payload = {
        bill_reminders: next.bill_reminders,
        subscription_alerts: next.subscription_alerts,
        payment_updates: next.payment_updates,
        savings_milestones: next.savings_milestones,
        email_enabled: next.email_enabled,
        push_enabled: next.push_enabled,
        timezone: next.timezone,
      };
      const updated = await api<NotificationPreferences>('/notification-preferences', { method: 'PUT', body: JSON.stringify(payload) });
      setNotificationPreferences(updated);
      if (!next.push_enabled && notificationPreferences?.push_enabled) {
        const registeredHash = pushDeviceHash || await getItem('billpay.push-token-hash');
        if (registeredHash) await api(`/push-devices/${registeredHash}`, { method: 'DELETE' });
        await removeItem('billpay.push-token-hash'); setPushDeviceHash(null);
      }
    } catch (error: any) { setLoadError(error.message || 'Could not save notification preferences.'); }
  }

  function navigate(target: string) {
    setScreen(target as Screen); setMobileMoreOpen(false); setLoadError('');
  }

  if (!token && !showAuth) return <LandingScreen
    onSignIn={() => { setAuthMode('login'); setAuthError(''); setAuthNotice(''); setShowAuth(true); }}
    onRegister={() => { setAuthMode('register'); setAuthError(''); setAuthNotice(''); setShowAuth(true); }} />;

  if (!token) return <AuthScreen mode={authMode} setMode={setAuthMode} email={email} setEmail={setEmail} password={password} setPassword={setPassword}
    fullName={fullName} setFullName={setFullName} resetToken={resetToken} resetUrl={resetUrl} busy={saving} error={authError} notice={authNotice}
    onAuthenticate={authenticate} onForgot={requestPasswordReset} onReset={resetPassword} onBackToLanding={() => setShowAuth(false)} />;

  const hour = new Date().getHours();
  const firstName = profile?.full_name.split(' ')[0];
  const greeting = `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}${firstName ? `, ${firstName}` : ''}`;
  const selectedNav = navItems.find((item) => item.name === screen);
  const initials = profile?.full_name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'BP';
  const dashboardLoading = loadingScreen === 'Overview';
  const currentScreenEmpty = screen === 'Overview' ? !dashboard
    : screen === 'Bills' ? !bills.length : screen === 'Payments' ? !payments.length
      : screen === 'Subscriptions' ? !subscriptionOverview : screen === 'Savings goals' ? !goals.length
        : screen === 'Notifications' ? !notifications.length : false;

  function screenContent() {
    if (screen === 'Overview') return <DashboardScreen greeting={greeting} compact={compact} dashboard={dashboard} bills={bills} payments={payments}
      subscriptions={subscriptionOverview?.items || []} goals={goals} insight={dashboardInsight} insightLoading={dashboardInsightLoading}
      insightError={dashboardInsightError} onGenerateInsight={generateDashboardInsight} onNavigate={navigate}
      onQuestion={(question) => { setPendingQuestion(question); navigate('AI assistant'); }} />;
    if (screen === 'Bills') return <BillsScreen bills={bills} compact={compact} payingBillId={payingBillId} onAdd={() => { setEditingBill(null); setBillModalOpen(true); }} onEdit={(bill) => { setEditingBill(bill); setBillModalOpen(true); }} onPay={payBill} />;
    if (screen === 'Payments') return <PaymentsScreen payments={payments} bills={bills} summary={paymentSummary} compact={compact} />;
    if (screen === 'Subscriptions') return <SubscriptionsScreen data={subscriptionOverview} compact={compact} onAdd={() => { setEditingSubscription(null); setSubscriptionModalOpen(true); }} onEdit={(item) => { setEditingSubscription(item); setSubscriptionModalOpen(true); }} />;
    if (screen === 'Savings goals') return <SavingsGoalsScreen goals={goals} compact={compact} saving={saving} onAdd={() => setGoalModalOpen(true)} onContribute={contribute} />;
    if (screen === 'AI assistant') return <AssistantScreen messages={chatMessages} loading={assistantLoading} error={assistantError} onSend={sendAssistantMessage} initialQuestion={pendingQuestion} />;
    if (screen === 'Notifications') return <NotificationsScreen items={notifications} total={notificationTotal} loadingMore={notificationsLoadingMore} onLoadMore={loadMoreNotifications} compact={compact} loading={loadingScreen === 'Notifications'} onOpen={markNotificationRead} onDelete={deleteNotification} onMarkAllRead={markAllNotificationsRead} />;
    return <ProfileScreen profile={profile} loading={loadingScreen === 'Settings'} preferences={notificationPreferences} onSavePreferences={saveNotificationPreferences} onSignOut={signOut} />;
  }

  return <View style={s.app}>
    <StatusBar style={compact ? 'dark' : 'light'} />
    {!compact && <View style={[s.sidebar, narrow && s.sidebarNarrow]}>
      <Pressable onPress={() => navigate('Overview')} style={s.brand} accessibilityRole="button" accessibilityLabel="Go to overview">
        <BillPayLogo size="medium" tagline={!narrow} markOnly={narrow} />
      </Pressable>
      {!narrow && <Text style={s.navSection}>WORKSPACE</Text>}
      <View style={s.navList}>{navItems.map((item) => <Pressable key={item.name} onPress={() => navigate(item.name)} accessibilityRole="button" accessibilityLabel={item.label}
        style={({ pressed }) => [s.navItem, screen === item.name && s.navItemActive, pressed && s.navItemPressed, narrow && s.navItemNarrow]}>
        <View style={s.navIconWrap}><Icon name={item.icon} size={18} color={screen === item.name ? c.blue : c.muted} />{item.name === 'Notifications' && unreadCount > 0 ? <View style={s.navUnreadDot}><Text style={s.navUnreadText}>{unreadCount > 99 ? '99+' : unreadCount}</Text></View> : null}</View>{!narrow && <Text style={[s.navText, screen === item.name && s.navTextActive]}>{item.label}</Text>}{screen === item.name && !narrow && <View style={s.activeMarker} />}
      </Pressable>)}</View>
      <View style={s.sidebarSpacer} />
      {!narrow && <View style={s.sidebarTip}><View style={s.tipIcon}><Icon name="ShieldCheck" size={16} color={c.blue} /></View><Text style={s.tipTitle}>Your money, your pace</Text><Text style={s.tipCopy}>Small, steady steps can make a real difference.</Text></View>}
      <Pressable onPress={() => navigate('Settings')} style={[s.profileCard, narrow && s.profileCardNarrow]} accessibilityRole="button" accessibilityLabel="Open profile and settings">
        <View style={s.avatar}><Text style={s.avatarText}>{initials}</Text></View>{!narrow && <View style={{ flex: 1, minWidth: 0 }}><Text style={s.profileName} numberOfLines={1}>{profile?.full_name || 'My account'}</Text><Text style={s.profileSub} numberOfLines={1}>{profile?.email || 'Personal account'}</Text></View>}<Icon name="ChevronRight" size={15} color={c.muted} />
      </Pressable>
    </View>}

    <View style={s.main}>
      <View style={[s.topbar, compact && s.topbarCompact]}>
        {compact ? <Pressable onPress={() => navigate('Overview')} style={s.mobileBrand}><BillPayLogo size="small" /></Pressable>
          : <View><Text style={s.breadcrumb}>{selectedNav?.label.toUpperCase()}</Text><Text style={s.topbarDate}>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Text></View>}
        <View style={s.topbarActions}>
          <View style={s.secureBadge}><Icon name="ShieldCheck" size={13} color={c.success} /><Text style={s.secureText}>Private account</Text></View>
          <Pressable onPress={() => navigate('Settings')} style={s.topAvatar} accessibilityRole="button" accessibilityLabel="Open profile"><Text style={s.topAvatarText}>{initials}</Text></Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={[s.content, compact && s.contentCompact]} keyboardShouldPersistTaps="handled">
        {screen !== 'Overview' ? <Pressable onPress={() => navigate('Overview')} accessibilityRole="button" accessibilityLabel="Back to overview"
          style={({ pressed }) => [s.backToOverview, pressed && s.backToOverviewPressed]}>
          <Icon name="ArrowLeft" size={15} color={c.white} /><Text style={s.backToOverviewText}>Back to overview</Text>
        </Pressable> : null}
        {loadError ? <View style={s.errorWrap}><ErrorState message={loadError} onRetry={refresh} /></View> : null}
        {loadingScreen === screen && currentScreenEmpty ? <LoadingState /> : screenContent()}
        <Text style={s.footer}>BillPay  ·  Your financial information is private and securely scoped to your account.</Text>
      </ScrollView>

      {compact && <View style={s.bottomNav}>
        {(['Overview', 'Bills', 'Payments', 'Subscriptions', 'Savings goals'] as Screen[]).map((name) => {
          const item = navItems.find((entry) => entry.name === name)!;
          return <Pressable key={name} onPress={() => navigate(name)} accessibilityRole="button" accessibilityLabel={item.label} style={s.bottomItem}>
            <View style={[s.bottomIconWrap, screen === name && s.bottomIconWrapActive]}><Icon name={item.icon} size={17} color={screen === name ? c.blue : c.muted} /></View><Text style={[s.bottomLabel, screen === name && s.bottomLabelActive]}>{name === 'Overview' ? 'Home' : name === 'Savings goals' ? 'Goals' : name}</Text>
          </Pressable>;
        })}
        <Pressable onPress={() => setMobileMoreOpen(true)} style={s.bottomItem} accessibilityRole="button" accessibilityLabel="More navigation"><View style={[s.bottomIconWrap, mobileMoreOpen && s.bottomIconWrapActive]}><Icon name="Menu" size={17} color={mobileMoreOpen ? c.blue : c.muted} /></View><Text style={s.bottomLabel}>More</Text></Pressable>
      </View>}
    </View>

    <BillFormModal visible={billModalOpen} initial={editingBill} saving={saving} onClose={() => { setBillModalOpen(false); setEditingBill(null); }} onSave={saveBill} />
    <SubscriptionFormModal visible={subscriptionModalOpen} initial={editingSubscription} saving={saving} onClose={() => { setSubscriptionModalOpen(false); setEditingSubscription(null); }} onSave={saveSubscription} />
    <GoalFormModal visible={goalModalOpen} saving={saving} onClose={() => setGoalModalOpen(false)} onSave={saveGoal} />
    {screen !== 'AI assistant' && <FloatingAssistant messages={chatMessages} loading={assistantLoading} error={assistantError} onSend={sendAssistantMessage} onOpenFullAssistant={() => navigate('AI assistant')} />}

    <Modal visible={mobileMoreOpen} transparent animationType="fade" onRequestClose={() => setMobileMoreOpen(false)}>
      <Pressable style={s.moreBackdrop} onPress={() => setMobileMoreOpen(false)}><View style={s.moreMenu}>
        <Text style={s.moreHeading}>More from BillPay</Text>{navItems.filter((item) => ['AI assistant', 'Notifications', 'Settings'].includes(item.name)).map((item) => <Pressable key={item.name} onPress={() => navigate(item.name)} style={s.moreRow}><Icon name={item.icon} size={17} color={c.navyBlue} /><Text style={s.moreText}>{item.label}</Text>{item.name === 'Notifications' && unreadCount > 0 ? <Text style={s.moreBadge}>{unreadCount > 99 ? '99+' : unreadCount}</Text> : null}<Icon name="ChevronRight" size={15} color={c.muted} /></Pressable>)}
        <Button title="Close" variant="ghost" onPress={() => setMobileMoreOpen(false)} />
      </View></Pressable>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  app: { flex: 1, flexDirection: 'row', backgroundColor: c.background },
  backToOverview: { alignSelf: 'flex-start', minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.navy, borderRadius: 999, paddingHorizontal: 15, marginBottom: 16 },
  backToOverviewPressed: { opacity: 0.82, transform: [{ scale: 0.98 }] }, backToOverviewText: { color: c.white, fontSize: 10, fontWeight: '800' },
  sidebar: { width: 250, backgroundColor: c.background, borderRightWidth: 1, borderRightColor: c.border, paddingHorizontal: 18, paddingTop: 25, paddingBottom: 14 },
  sidebarNarrow: { width: 76, alignItems: 'center', paddingHorizontal: 10 },
  brand: { minHeight: 45, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  brandMark: { width: 36, height: 36, borderRadius: 12, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' }, brandMarkSmall: { width: 31, height: 31, borderRadius: 10, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' }, brandMarkText: { color: c.white, fontSize: 18, fontWeight: '900' },
  brandName: { color: c.navy, fontSize: 17, fontWeight: '900', letterSpacing: -0.5 }, brandCaption: { color: c.muted, fontSize: 7, fontWeight: '800', letterSpacing: 1.1, marginTop: 2 },
  navSection: { color: c.faint, fontSize: 8, fontWeight: '800', letterSpacing: 1.2, marginTop: 39, marginBottom: 11, paddingHorizontal: 9 }, navList: { gap: 5 },
  navItem: { minHeight: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10 }, navItemNarrow: { width: 48, justifyContent: 'center', paddingHorizontal: 0 }, navItemActive: { backgroundColor: c.blueTint }, navItemPressed: { opacity: 0.75 }, navText: { color: c.muted, fontSize: 11, fontWeight: '600', flex: 1 }, navTextActive: { color: c.blue, fontWeight: '800' }, activeMarker: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.blue }, navIconWrap: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center', position: 'relative' }, navUnreadDot: { position: 'absolute', minWidth: 15, height: 15, borderRadius: 8, backgroundColor: c.danger, top: -6, right: -8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }, navUnreadText: { color: c.white, fontSize: 7, lineHeight: 10, fontWeight: '900' },
  sidebarSpacer: { flex: 1, minHeight: 28 }, sidebarTip: { padding: 13, borderWidth: 1, borderColor: c.border, backgroundColor: c.white, borderRadius: 14, marginBottom: 15 }, tipIcon: { width: 29, height: 29, borderRadius: 9, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center' }, tipTitle: { color: c.navy, fontSize: 10, fontWeight: '800', marginTop: 9 }, tipCopy: { color: c.muted, fontSize: 9, lineHeight: 14, marginTop: 4 },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 55, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 13, paddingHorizontal: 2 }, profileCardNarrow: { justifyContent: 'center' }, avatar: { width: 34, height: 34, borderRadius: 12, backgroundColor: c.blueTintStrong, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: c.navyBlue, fontSize: 10, fontWeight: '800' }, profileName: { color: c.text, fontSize: 10, fontWeight: '800' }, profileSub: { color: c.muted, fontSize: 8, marginTop: 3 },
  main: { flex: 1, minWidth: 0 }, topbar: { height: 65, backgroundColor: c.background, borderBottomWidth: 1, borderBottomColor: c.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 30 }, topbarCompact: { height: 56, paddingHorizontal: 16 }, breadcrumb: { color: c.navyBlue, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 }, topbarDate: { color: c.muted, fontSize: 9, marginTop: 3 }, topbarActions: { flexDirection: 'row', alignItems: 'center', gap: 10 }, secureBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: c.successTint }, secureText: { color: c.success, fontSize: 8, fontWeight: '800' }, topAvatar: { width: 34, height: 34, borderRadius: 12, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' }, topAvatarText: { color: c.white, fontSize: 10, fontWeight: '800' }, mobileBrand: { flexDirection: 'row', alignItems: 'center', gap: 7 }, mobileBrandName: { color: c.navy, fontSize: 15, fontWeight: '900' },
  content: { padding: 29, paddingBottom: 44, maxWidth: 1540, width: '100%', alignSelf: 'center' }, contentCompact: { paddingHorizontal: 15, paddingTop: 19, paddingBottom: 26 }, errorWrap: { marginBottom: 14 }, footer: { color: c.faint, fontSize: 8, textAlign: 'center', marginTop: 19, marginBottom: 10 },
  bottomNav: { minHeight: 65, backgroundColor: c.white, borderTopWidth: 1, borderColor: c.border, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingHorizontal: 3 }, bottomItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 5 }, bottomIconWrap: { width: 30, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, bottomIconWrapActive: { backgroundColor: c.blueTint }, bottomLabel: { color: c.muted, fontSize: 7, fontWeight: '600' }, bottomLabelActive: { color: c.blue, fontWeight: '800' },
  moreBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16,24,40,0.36)' }, moreMenu: { backgroundColor: c.white, padding: 18, paddingBottom: 25, borderTopLeftRadius: 22, borderTopRightRadius: 22 }, moreHeading: { color: c.text, fontSize: 15, fontWeight: '800', marginBottom: 8 }, moreRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderColor: c.border }, moreText: { color: c.text, fontSize: 11, fontWeight: '700', flex: 1 }, moreBadge: { color: c.white, backgroundColor: c.danger, fontSize: 8, fontWeight: '800', overflow: 'hidden', borderRadius: 9, paddingHorizontal: 6, paddingVertical: 3 },
});
