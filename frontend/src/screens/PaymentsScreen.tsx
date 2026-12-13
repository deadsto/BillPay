import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bill, Payment, PaymentSummary } from '../api';
import { Icon } from '../components/Icon';
import { Badge, Card, EmptyState, PageHeading, SearchField, SectionTitle } from '../components/ui';
import { colors as c, radius } from '../theme';
import { ProviderIcon } from './DashboardScreen';

const money = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Date unavailable';

export function PaymentsScreen({ payments, bills, summary, compact }: { payments: Payment[]; bills: Bill[]; summary: PaymentSummary | null; compact: boolean }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const billMap = new Map(bills.map((bill) => [bill.id, bill]));
  const statuses = ['All', 'successful', 'pending', 'failed'];
  const rows = useMemo(() => [...payments].filter((payment) => {
    const bill = billMap.get(payment.bill_id);
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || `${bill?.bill_name || ''} ${bill?.provider || ''} ${payment.transaction_id || ''} ${payment.payment_method}`.toLowerCase().includes(query);
    return matchesSearch && (filter === 'All' || payment.payment_status.toLowerCase() === filter);
  }).sort((a, b) => new Date(b.payment_date || 0).getTime() - new Date(a.payment_date || 0).getTime()), [payments, bills, search, filter]);

  return <>
    <PageHeading eyebrow="PAYMENT ACTIVITY" title="Payments" subtitle="A clear record of transactions made from your account." />
    <View style={[s.summaryGrid, compact && s.summaryGridCompact]}>
      <SummaryCard icon="ArrowLeftRight" label="All transactions" value={String(summary?.count ?? payments.length)} tint={c.blueTint} color={c.blue} />
      <SummaryCard icon="CheckCircle2" label="Paid successfully" value={money(summary?.successful_amount ?? 0)} tint={c.successTint} color={c.success} />
      <SummaryCard icon="Clock3" label="Pending" value={String(summary?.pending_count ?? payments.filter((x) => x.payment_status === 'pending').length)} tint={c.warningTint} color={c.warning} />
      <SummaryCard icon="CircleAlert" label="Failed" value={String(summary?.failed_count ?? payments.filter((x) => x.payment_status === 'failed').length)} tint={c.dangerTint} color={c.danger} />
    </View>
    <Card style={s.historyCard}>
      <SectionTitle tone="dark" title="Transaction history" subtitle={`${rows.length} matching records`} />
      <View style={[s.controls, compact && s.controlsCompact]}>
        <SearchField value={search} onChangeText={setSearch} placeholder="Search bill, provider or transaction" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
          {statuses.map((status) => <Pressable key={status} onPress={() => setFilter(status)} style={[s.filter, filter === status && s.filterActive]}><Text style={[s.filterText, filter === status && s.filterTextActive]}>{status === 'All' ? 'All' : status[0].toUpperCase() + status.slice(1)}</Text></Pressable>)}
        </ScrollView>
      </View>
      {rows.length ? <View>{rows.map((payment) => {
        const bill = billMap.get(payment.bill_id);
        const tone = payment.payment_status === 'successful' ? 'success' : payment.payment_status === 'failed' ? 'danger' : 'warning';
        return <View key={payment.id} style={[s.paymentRow, compact && s.paymentRowCompact]}>
          <ProviderIcon category={bill?.bill_type || 'payment'} />
          <View style={s.paymentMain}>
            <Text style={s.billTitle}>{bill?.bill_name || `Bill payment #${payment.bill_id}`}</Text>
            <Text style={s.meta}>{bill?.provider || payment.payment_method}  ·  {dateLabel(payment.payment_date)}</Text>
            <Text style={s.transactionId} numberOfLines={1}>Transaction: {payment.transaction_id || 'Not provided'}</Text>
          </View>
          <View style={s.amountCol}><Text style={s.amount}>{money(payment.amount)}</Text><Badge label={payment.payment_status} tone={tone} /></View>
        </View>;
      })}</View> : <EmptyState tone="dark" icon="ArrowLeftRight" title={payments.length ? 'No matching transactions' : 'No payments yet'} description={payments.length ? 'Try a different search or status filter.' : 'Payment history will appear here after you pay a bill.'} />}
    </Card>
  </>;
}

function SummaryCard({ icon, label, value, tint, color }: { icon: any; label: string; value: string; tint: string; color: string }) {
  return <Card style={s.summaryCard}><View style={[s.summaryIcon, { backgroundColor: tint }]}><Icon name={icon} size={17} color={color} /></View><Text style={s.summaryLabel}>{label}</Text><Text style={s.summaryValue}>{value}</Text></Card>;
}

const s = StyleSheet.create({
  summaryGrid: { flexDirection: 'row', gap: 11, marginBottom: 15 }, summaryGridCompact: { flexWrap: 'wrap' }, summaryCard: { flex: 1, minWidth: 145, padding: 15, backgroundColor: '#202020', borderColor: '#202020' },
  summaryIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, summaryLabel: { color: '#BDBDBD', fontSize: 9, fontWeight: '700', marginTop: 12 }, summaryValue: { color: c.white, fontSize: 18, fontWeight: '800', marginTop: 4 },
  historyCard: { padding: 18, backgroundColor: '#202020', borderColor: '#202020' }, controls: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }, controlsCompact: { flexDirection: 'column', alignItems: 'stretch' }, filters: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  filter: { borderWidth: 1, borderColor: c.border, paddingHorizontal: 9, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: c.white }, filterActive: { borderColor: c.navy, backgroundColor: c.navy }, filterText: { color: c.muted, fontSize: 9, fontWeight: '700' }, filterTextActive: { color: c.white },
  paymentRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderColor: '#3D3D3D' }, paymentRowCompact: { alignItems: 'flex-start' }, paymentMain: { flex: 1, minWidth: 0 }, billTitle: { color: c.white, fontSize: 11, fontWeight: '800' }, meta: { color: '#BDBDBD', fontSize: 9, marginTop: 4 }, transactionId: { color: '#9AA4B5', fontSize: 8, marginTop: 4 }, amountCol: { alignItems: 'flex-end', gap: 5 }, amount: { color: c.white, fontSize: 11, fontWeight: '800' },
});
