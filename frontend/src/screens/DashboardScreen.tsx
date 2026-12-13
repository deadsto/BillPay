import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Bill, DashboardData, Goal, Payment, Subscription } from '../api';
import { Icon, IconName } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { Badge, Button, Card, EmptyState, IconTile, SectionTitle } from '../components/ui';
import { brandFontFamily, bodyFontFamily } from '../components/BillPayLogo';
import { colors as c, radius } from '../theme';

const money = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0);
const dateLabel = (date: string) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

function MetricCard({ icon, label, description, tint, color, compact, onPress, badgeIcon }: { icon: IconName; label: string; description: string; tint: string; color: string; compact: boolean; onPress: () => void; badgeIcon: IconName }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label}. Details`} onPress={onPress}
    style={({ pressed }) => [s.metricCard, compact && s.metricCardCompact, pressed && s.metricCardPressed]}>
    <View style={[s.metricCopy, compact && s.metricCopyCompact]}>
      <Text style={s.metricLabel}>{label}</Text>
      <Text style={s.metricHint}>{description}</Text>
      <View style={s.metricDetails}><Text style={s.metricDetailsText}>Details</Text></View>
    </View>
    <View style={[s.metricArtwork, compact && s.metricArtworkCompact, { backgroundColor: tint }]}>
      <Icon name={icon} size={compact ? 30 : 38} color={color} strokeWidth={2.2} />
      <View style={[s.metricArtworkBadge, { backgroundColor: color }]}><Icon name={badgeIcon} size={14} color={c.white} strokeWidth={2.6} /></View>
    </View>
  </Pressable>;
}

export function DashboardScreen({
  greeting, compact, dashboard, bills, payments, subscriptions, goals, insight, insightLoading, insightError, onGenerateInsight, onNavigate, onQuestion,
}: {
  greeting: string; compact: boolean; dashboard: DashboardData | null; bills: Bill[]; payments: Payment[];
  subscriptions: Subscription[]; goals: Goal[]; insight: string; insightLoading: boolean; insightError: string;
  onGenerateInsight: () => void; onNavigate: (screen: string) => void; onQuestion: (question: string) => void;
}) {
  const upcoming = dashboard?.upcoming_bills || [];
  const recent = [...payments].sort((a, b) => new Date(b.payment_date || 0).getTime() - new Date(a.payment_date || 0).getTime()).slice(0, 5);
  const billById = new Map(bills.map((bill) => [bill.id, bill]));
  const activeSubscriptions = subscriptions.filter((item) => item.is_active).length;
  const upcomingBills = bills.filter((bill) => !bill.is_paid && new Date(bill.due_date).getTime() >= Date.now());
  const upcomingTotal = upcomingBills.reduce((sum, bill) => sum + bill.amount, 0);
  const saved = goals.reduce((sum, goal) => sum + goal.saved_amount, 0);
  const savingsProgress = goals.length ? goals.reduce((sum, goal) => sum + Math.min(100, goal.saved_amount / Math.max(goal.target_amount, 1) * 100), 0) / goals.length : 0;

  return <>
    <View style={[s.hero, compact && s.heroCompact]}>
      <View style={s.heroText}>
        <Text style={s.heroEyebrow}>YOUR MONEY, AT A GLANCE</Text>
        <Text style={s.heroTitle}>{greeting}.<Text style={{ color: c.accent }}> Your finances are in view.</Text></Text>
        <Text style={s.heroDescription}>Track what is due, see where your money goes, and keep your plans moving forward.</Text>
        <Pressable onPress={() => onNavigate('Bills')} style={s.heroLink}><Text style={s.heroLinkText}>Review upcoming bills</Text><Icon name="ArrowRight" size={15} color={c.white} /></Pressable>
      </View>
      <View style={[s.heroBalance, compact && s.heroBalanceCompact]}>
        <View style={s.balanceTop}><Text style={s.balanceLabel}>EXPECTED THIS MONTH</Text><Icon name="TrendingUp" size={16} color={c.accent} /></View>
        <Text style={s.balanceValue}>{dashboard ? money(dashboard.monthly_expenses) : '--'}</Text>
        <Text style={s.balanceFoot}>Bills due soon + recurring plans</Text>
        <View style={s.balanceRule} />
        <View style={s.balanceBottom}><Text style={s.balanceBottomLabel}>Across {bills.length} bills</Text><Text style={s.balanceBottomLabel}>{activeSubscriptions} active subscriptions</Text></View>
      </View>
      <View style={s.heroCircleA} /><View style={s.heroCircleB} />
    </View>

    <View style={[s.metricsSection, compact && s.metricsSectionCompact]}>
      <Text style={s.metricsHeading}>Explore what you can do with BillPay</Text>
      <View style={s.metrics}>
        <MetricCard compact={compact} icon="ReceiptText" badgeIcon="Check" label="Total bills" description={`${bills.length} bills in one place, with ${dashboard?.unpaid_bills ?? 0} still unpaid.`} tint="#E8EEFF" color="#4278F5" onPress={() => onNavigate('Bills')} />
        <MetricCard compact={compact} icon="CalendarClock" badgeIcon="Clock3" label="Upcoming payments" description={`${money(upcomingTotal)} due soon, so you never miss a date.`} tint="#FFE8D5" color="#F18C31" onPress={() => onNavigate('Payments')} />
        <MetricCard compact={compact} icon="RefreshCw" badgeIcon="CheckCircle2" label="Subscriptions" description={`${activeSubscriptions} active plans costing ${money(dashboard?.monthly_subscription_total || 0)} a month.`} tint="#EEE4FF" color="#8457E9" onPress={() => onNavigate('Subscriptions')} />
        <MetricCard compact={compact} icon="Target" badgeIcon="TrendingUp" label="Saved so far" description={`${Math.round(savingsProgress)}% average progress across your goals.`} tint="#DDF7EA" color="#27A879" onPress={() => onNavigate('Savings goals')} />
      </View>
    </View>

    <View style={s.mainGrid}>
      <Card style={s.savingsCard}>
        <SectionTitle tone="dark" title="Savings progress" subtitle="Your goals, moving forward" action={<Pressable onPress={() => onNavigate('Savings goals')} accessibilityRole="button" accessibilityLabel="View savings goals"><Icon name="ChevronRight" size={18} color={c.white} /></Pressable>} />
        {goals.length ? <View style={s.goalList}>{goals.slice(0, 3).map((goal) => {
          const percent = Math.min(100, goal.saved_amount / Math.max(goal.target_amount, 1) * 100);
          return <View key={goal.id} style={s.goalRow}>
            <View style={s.goalRowTop}><Text style={s.goalNameDark} numberOfLines={1}>{goal.goal_name}</Text><Text style={s.goalPercent}>{Math.round(percent)}%</Text></View>
            <ProgressBar value={percent} color={goal.status === 'completed' ? c.success : c.blue} height={7} />
            <Text style={s.goalAmounts}>{money(goal.saved_amount)} <Text style={s.goalTarget}>of {money(goal.target_amount)}</Text></Text>
          </View>;
        })}</View> : <EmptyState tone="dark" icon="Target" title="No goals yet" description="Create a savings goal and your progress will show here." />}
        {goals.length > 0 && <Button title="See all goals" icon="ArrowRight" variant="ghost" onPress={() => onNavigate('Savings goals')} style={s.cardAction} />}
      </Card>
    </View>

    <View style={[s.lowerGrid, compact && s.lowerGridCompact]}>
      <Card style={s.listCard}>
        <SectionTitle tone="dark" title="Upcoming bills" subtitle="Keep an eye on the next due dates" action={<Pressable onPress={() => onNavigate('Bills')} accessibilityRole="button"><Text style={s.linkTextDark}>View all</Text></Pressable>} />
        {upcoming.length ? upcoming.map((bill) => <View key={bill.id} style={s.billRow}>
          <ProviderIcon category={bill.bill_type} />
          <View style={s.billInfo}><Text style={s.billName} numberOfLines={1}>{bill.bill_name}</Text><Text style={s.billMeta}>{bill.provider || bill.bill_type}  ·  {dateLabel(bill.due_date)}</Text></View>
          <View style={s.billRight}><Text style={s.billAmount}>{money(bill.amount)}</Text><Badge label="Upcoming" tone="info" /></View>
        </View>) : <EmptyState tone="dark" icon="CheckCircle2" title="All caught up" description="No unpaid bills are coming due." />}
      </Card>

      <Card style={s.listCard}>
        <SectionTitle tone="dark" title="Recent transactions" subtitle="Latest activity on your account" action={<Pressable onPress={() => onNavigate('Payments')} accessibilityRole="button"><Text style={s.linkTextDark}>History</Text></Pressable>} />
        {recent.length ? recent.map((payment) => {
          const bill = billById.get(payment.bill_id);
          return <View key={payment.id} style={s.transactionRow}>
            <ProviderIcon category={bill?.bill_type || 'payment'} />
            <View style={s.billInfo}><Text style={s.billName} numberOfLines={1}>{bill?.bill_name || `Bill payment #${payment.bill_id}`}</Text><Text style={s.billMeta}>{payment.payment_method}  ·  {payment.payment_date ? dateLabel(payment.payment_date) : 'Date unavailable'}</Text></View>
            <View style={s.billRight}><Text style={s.billAmount}>{money(payment.amount)}</Text><Badge label={payment.payment_status} tone={payment.payment_status === 'successful' ? 'success' : payment.payment_status === 'failed' ? 'danger' : 'warning'} /></View>
          </View>;
        }) : <EmptyState tone="dark" icon="ArrowLeftRight" title="No transactions yet" description="Completed and pending payments will appear here." />}
      </Card>
    </View>

    <Card style={s.insightCard}>
      <View style={s.insightHeader}><View style={s.insightIcon}><Icon name="Sparkles" size={18} color={c.blue} /></View><View style={{ flex: 1 }}><Text style={s.insightTitle}>Your financial co-pilot</Text><Text style={s.insightSubtitle}>Get a clear answer using your BillPay account data.</Text></View><Badge label="AI assistant" tone="info" /></View>
      {insight ? <View style={s.insightResult}><Text style={s.insightResultLabel}>ACCOUNT INSIGHT</Text><Text style={s.insightResultText}>{insight}</Text></View> : <Text style={s.insightPrompt}>Ask BillPay to review your bills, subscriptions and savings progress.</Text>}
      {insightError ? <Text style={s.insightError}>{insightError}</Text> : null}
      <Button title={insightLoading ? 'Reviewing your account...' : insight ? 'Refresh account insight' : 'Generate account insight'} icon={insightLoading ? undefined : 'Sparkles'} onPress={onGenerateInsight} loading={insightLoading} variant="secondary" style={s.insightAction} />
      <View style={[s.suggestionRow, compact && s.suggestionRowCompact]}>
        {['What bills are due next?', 'How much do I spend on subscriptions?', 'How are my savings goals progressing?'].map((question) => <Pressable key={question} onPress={() => onQuestion(question)} style={({ pressed }) => [s.suggestion, pressed && s.suggestionPressed]}><Text style={s.suggestionText}>{question}</Text><Icon name="ArrowUpRight" size={14} color={c.blue} /></Pressable>)}
      </View>
    </Card>
  </>;
}

export function ProviderIcon({ category }: { category: string }) {
  const value = category.toLowerCase();
  let icon: IconName = 'ReceiptText'; let tint = c.blueTint; let color = c.blue;
  if (value.includes('electric') || value.includes('power')) { icon = 'Zap'; tint = c.warningTint; color = c.warning; }
  else if (value.includes('water')) { icon = 'Droplets'; tint = c.tealTint; color = c.teal; }
  else if (value.includes('internet') || value.includes('wifi')) { icon = 'Wifi'; tint = c.purpleTint; color = c.purple; }
  else if (value.includes('mobile') || value.includes('phone')) { icon = 'Smartphone'; tint = c.successTint; color = c.success; }
  else if (value.includes('gas')) { icon = 'Flame'; tint = c.dangerTint; color = c.danger; }
  else if (value.includes('payment')) { icon = 'ArrowLeftRight'; tint = c.successTint; color = c.success; }
  return <IconTile icon={icon} tint={tint} color={color} size={40} />;
}

const s = StyleSheet.create({
  hero: { minHeight: 206, borderRadius: 22, padding: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 24, backgroundColor: c.navy, overflow: 'hidden', marginBottom: 17, position: 'relative' },
  heroCompact: { flexDirection: 'column', alignItems: 'stretch', padding: 21, gap: 18 },
  heroText: { flex: 1, zIndex: 1, maxWidth: 610 }, heroEyebrow: { color: c.accent, fontWeight: '800', fontSize: 9, letterSpacing: 1.3 },
  heroTitle: { color: c.white, fontSize: 27, lineHeight: 34, fontWeight: '800', letterSpacing: -0.8, marginTop: 11 }, heroDescription: { color: '#BEC8D8', fontSize: 12, lineHeight: 19, maxWidth: 470, marginTop: 8 },
  heroLink: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', marginTop: 17 }, heroLinkText: { color: c.white, fontSize: 10, fontWeight: '800' },
  heroBalance: { width: 255, backgroundColor: '#1B2B47', borderColor: '#334662', borderWidth: 1, borderRadius: 16, padding: 16, zIndex: 1 }, heroBalanceCompact: { width: '100%' },
  balanceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, balanceLabel: { color: '#AEBBD0', fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  balanceValue: { color: c.white, fontSize: 26, fontWeight: '800', letterSpacing: -0.6, marginTop: 9 }, balanceFoot: { color: '#AEBBD0', fontSize: 9, marginTop: 4 }, balanceRule: { height: 1, backgroundColor: '#3A4A64', marginVertical: 12 }, balanceBottom: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 }, balanceBottomLabel: { color: '#C2CCDB', fontSize: 8 },
  heroCircleA: { position: 'absolute', width: 220, height: 220, borderRadius: 110, right: 210, top: -150, backgroundColor: '#243B64', opacity: 0.6 }, heroCircleB: { position: 'absolute', width: 130, height: 130, borderRadius: 65, right: -52, bottom: -75, backgroundColor: c.blue, opacity: 0.12 },
  metricsSection: { backgroundColor: '#080808', borderRadius: 23, padding: 24, marginBottom: 18 }, metricsSectionCompact: { padding: 14, borderRadius: 19 },
  metricsHeading: { color: c.white, fontFamily: brandFontFamily, fontSize: 25, lineHeight: 32, fontWeight: '800', letterSpacing: -0.7, marginBottom: 17 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 13 },
  metricCard: { flexBasis: '48%' as any, flexGrow: 1, minWidth: 230, minHeight: 174, padding: 20, borderRadius: 15, backgroundColor: '#202020', overflow: 'hidden', position: 'relative', flexDirection: 'row', alignItems: 'stretch', shadowColor: '#000000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  metricCardCompact: { flexBasis: '47%' as any, minWidth: 0, minHeight: 168, padding: 13 }, metricCardPressed: { opacity: 0.84, transform: [{ scale: 0.985 }] },
  metricCopy: { width: '76%' as any, justifyContent: 'space-between', zIndex: 1 }, metricCopyCompact: { width: '68%' as any },
  metricLabel: { color: c.white, fontFamily: brandFontFamily, fontSize: 15, lineHeight: 20, fontWeight: '800', letterSpacing: -0.25 },
  metricHint: { color: '#C2C2C2', fontFamily: bodyFontFamily, fontSize: 10, lineHeight: 16, marginTop: 6 },
  metricDetails: { alignSelf: 'flex-start', minHeight: 38, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8, backgroundColor: c.white, borderRadius: 999, marginTop: 12 },
  metricDetailsText: { color: '#111111', fontFamily: brandFontFamily, fontSize: 10, fontWeight: '700' },
  metricArtwork: { position: 'absolute', right: 25, top: '50%' as any, marginTop: -28, width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', shadowColor: '#000000', shadowOpacity: 0.32, shadowRadius: 8, shadowOffset: { width: 0, height: 5 }, elevation: 5 }, metricArtworkCompact: { right: 14, marginTop: -22, width: 44, height: 44, borderRadius: 16 },
  metricArtworkBadge: { position: 'absolute', width: 27, height: 27, right: -7, bottom: -5, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#202020', shadowColor: '#000000', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  mainGrid: { flexDirection: 'row', alignItems: 'stretch', marginBottom: 14 },
  savingsCard: { flex: 1, minWidth: 0, padding: 20, backgroundColor: '#202020', borderColor: '#202020' },
  goalList: { gap: 17 }, goalRow: { gap: 8 }, goalRowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, goalNameDark: { color: c.white, fontSize: 11, fontWeight: '700', flex: 1 }, goalPercent: { color: '#A99BFF', fontSize: 10, fontWeight: '800' }, goalAmounts: { color: c.white, fontSize: 9, fontWeight: '700' }, goalTarget: { color: '#BDBDBD', fontWeight: '500' }, cardAction: { alignSelf: 'flex-start', marginTop: 13, paddingHorizontal: 0 },
  lowerGrid: { flexDirection: 'row', alignItems: 'stretch', gap: 14, marginBottom: 14 }, lowerGridCompact: { flexDirection: 'column' }, listCard: { flex: 1, minWidth: 0, padding: 18, backgroundColor: '#202020', borderColor: '#202020' },
  billRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: '#3D3D3D', paddingVertical: 9 }, transactionRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: '#3D3D3D', paddingVertical: 8 }, billInfo: { flex: 1, minWidth: 0 }, billName: { color: c.white, fontSize: 11, fontWeight: '700' }, billMeta: { color: '#BDBDBD', fontSize: 9, marginTop: 4 }, billRight: { alignItems: 'flex-end', gap: 4 }, billAmount: { color: c.white, fontSize: 10, fontWeight: '800' }, linkTextDark: { color: c.accent, fontSize: 10, fontWeight: '800' },
  insightCard: { padding: 18, marginBottom: 16, backgroundColor: '#202020', borderColor: '#202020' }, insightHeader: { flexDirection: 'row', alignItems: 'center', gap: 11 }, insightIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center' }, insightTitle: { color: c.white, fontSize: 13, fontWeight: '800' }, insightSubtitle: { color: '#BDBDBD', fontSize: 10, marginTop: 4 }, insightPrompt: { color: '#BDBDBD', fontSize: 10, marginTop: 14 }, insightResult: { borderLeftWidth: 3, borderColor: c.blue, borderRadius: 9, backgroundColor: '#292929', padding: 13, marginTop: 14 }, insightResultLabel: { color: '#B5A9FF', fontSize: 8, fontWeight: '900', letterSpacing: 0.9 }, insightResultText: { color: c.white, fontSize: 10, lineHeight: 16, marginTop: 5 }, insightError: { color: c.danger, fontSize: 9, marginTop: 7 }, insightAction: { alignSelf: 'flex-start', marginTop: 11 }, suggestionRow: { flexDirection: 'row', gap: 9, marginTop: 15 }, suggestionRowCompact: { flexDirection: 'column' }, suggestion: { flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderWidth: 1, borderColor: '#454545', backgroundColor: '#2B2B2B', borderRadius: radius.sm, paddingHorizontal: 11 }, suggestionPressed: { backgroundColor: '#38334F' }, suggestionText: { color: c.white, fontSize: 9, fontWeight: '600', flex: 1 },
});
