import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Payment } from '../api';
import { colors as c, radius } from '../theme';
import { EmptyState, SectionTitle } from './ui';

const money = (amount: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(amount || 0);

type MonthSpend = { key: string; label: string; total: number; payments: number };

function aggregatePayments(payments: Payment[], monthCount: number): MonthSpend[] {
  const now = new Date();
  const months: MonthSpend[] = [];
  for (let offset = monthCount - 1; offset >= 0; offset -= 1) {
    const month = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
    months.push({ key, label: month.toLocaleDateString('en-IN', { month: 'short' }), total: 0, payments: 0 });
  }
  const buckets = new Map(months.map((month) => [month.key, month]));
  payments.forEach((payment) => {
    if (payment.payment_status !== 'successful' || !payment.payment_date) return;
    const date = new Date(payment.payment_date);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const month = buckets.get(key);
    if (month) {
      month.total += payment.amount;
      month.payments += 1;
    }
  });
  return months;
}

export function SpendingChart({ payments, compact = false }: { payments: Payment[]; compact?: boolean }) {
  const [monthCount, setMonthCount] = useState<6 | 12>(6);
  const months = useMemo(() => aggregatePayments(payments, monthCount), [payments, monthCount]);
  const [selectedKey, setSelectedKey] = useState('');
  const selected = months.find((month) => month.key === selectedKey) || months[months.length - 1];
  const max = Math.max(...months.map((month) => month.total), 0);
  const hasPayments = months.some((month) => month.total > 0);

  return (
    <View style={st.container}>
      <View style={st.header}>
        <SectionTitle title="Monthly spending" subtitle="Successful payments from your account" />
        <View style={st.periodSwitch}>
          {([6, 12] as const).map((count) => (
            <Pressable key={count} accessibilityRole="button" accessibilityLabel={`Show ${count} months`}
              onPress={() => { setMonthCount(count); setSelectedKey(''); }} style={[st.periodButton, monthCount === count && st.periodButtonActive]}>
              <Text style={[st.periodText, monthCount === count && st.periodTextActive]}>{count}M</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {hasPayments ? <>
        <View style={st.selectedSummary}>
          <View><Text style={st.selectedCaption}>{selected.label} ACTUAL SPEND</Text><Text style={st.selectedAmount}>{money(selected.total)}</Text></View>
          <Text style={st.paymentCount}>{selected.payments} {selected.payments === 1 ? 'payment' : 'payments'}</Text>
        </View>
        <View style={[st.chart, compact && st.chartCompact]}>
          <View style={st.yLabels}><Text style={st.axisLabel}>{money(max)}</Text><Text style={st.axisLabel}>{money(max / 2)}</Text><Text style={st.axisLabel}>{money(0)}</Text></View>
          <View style={st.plot}>
            <View style={st.gridLineTop} /><View style={st.gridLineMiddle} /><View style={st.gridLineBottom} />
            {months.map((month) => {
              const active = month.key === selected.key;
              const height = max > 0 ? Math.max(4, month.total / max * 122) : 4;
              return (
                <Pressable key={month.key} accessibilityRole="button" accessibilityLabel={`${month.label}: ${money(month.total)}`}
                  onPress={() => setSelectedKey(month.key)} style={st.barColumn}>
                  <View style={st.barTrack}><View style={[st.bar, active && st.barActive, { height }]} /></View>
                  <Text style={[st.monthLabel, active && st.monthLabelActive]}>{month.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </> : <EmptyState icon="ArrowLeftRight" title="No completed payments yet" description="Once a payment is completed, your actual monthly spending will appear here." />}
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  periodSwitch: { flexDirection: 'row', padding: 3, borderRadius: radius.sm, backgroundColor: c.background },
  periodButton: { minWidth: 36, alignItems: 'center', paddingHorizontal: 7, paddingVertical: 6, borderRadius: 7 },
  periodButtonActive: { backgroundColor: c.white, shadowColor: c.navy, shadowOpacity: 0.08, shadowRadius: 4, elevation: 1 },
  periodText: { color: c.muted, fontSize: 9, fontWeight: '700' }, periodTextActive: { color: c.blue },
  selectedSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 5 },
  selectedCaption: { color: c.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  selectedAmount: { color: c.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.4, marginTop: 3 },
  paymentCount: { color: c.muted, fontSize: 9, backgroundColor: c.background, paddingHorizontal: 8, paddingVertical: 5, borderRadius: radius.pill },
  chart: { height: 174, flexDirection: 'row', marginTop: 6 }, chartCompact: { height: 154 },
  yLabels: { width: 49, height: 132, justifyContent: 'space-between', paddingTop: 1, paddingBottom: 2 },
  axisLabel: { color: c.faint, fontSize: 8 },
  plot: { flex: 1, flexDirection: 'row', justifyContent: 'space-around', position: 'relative' },
  gridLineTop: { position: 'absolute', left: 0, right: 0, top: 0, borderTopWidth: 1, borderColor: c.border },
  gridLineMiddle: { position: 'absolute', left: 0, right: 0, top: 64, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.border },
  gridLineBottom: { position: 'absolute', left: 0, right: 0, top: 128, borderTopWidth: 1, borderColor: c.border },
  barColumn: { flex: 1, alignItems: 'center', minWidth: 15, zIndex: 1 },
  barTrack: { height: 129, width: '56%' as any, minWidth: 8, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', maxWidth: 26, minHeight: 4, backgroundColor: c.accent, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  barActive: { backgroundColor: c.blue },
  monthLabel: { color: c.faint, fontSize: 8, marginTop: 7 }, monthLabelActive: { color: c.blue, fontWeight: '800' },
});
