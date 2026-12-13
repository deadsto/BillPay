import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bill } from '../api';
import { Icon, IconName } from '../components/Icon';
import { Badge, Button, Card, EmptyState, IconButton, PageHeading, SearchField, TextField } from '../components/ui';
import { ProviderIcon } from './DashboardScreen';
import { colors as c, radius } from '../theme';

const money = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0);
type Filter = 'All' | 'Pending' | 'Paid' | 'Overdue';
type BillInput = Pick<Bill, 'bill_name' | 'bill_type' | 'provider' | 'amount' | 'due_date' | 'recurrence'>;

function statusOf(bill: Bill): Filter {
  if (bill.is_paid) return 'Paid';
  return new Date(bill.due_date).getTime() < Date.now() ? 'Overdue' : 'Pending';
}

export function BillsScreen({ bills, compact, payingBillId, onAdd, onEdit, onPay }: {
  bills: Bill[]; compact: boolean; payingBillId: number | null; onAdd: () => void; onEdit: (bill: Bill) => void; onPay: (bill: Bill) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [sort, setSort] = useState<'date' | 'amount'>('date');
  const [ascending, setAscending] = useState(true);
  const filters: Filter[] = ['All', 'Pending', 'Paid', 'Overdue'];
  const filtered = useMemo(() => bills.filter((bill) => {
    const matchesFilter = filter === 'All' || statusOf(bill) === filter;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || `${bill.bill_name} ${bill.bill_type} ${bill.provider || ''}`.toLowerCase().includes(term);
    return matchesFilter && matchesSearch;
  }).sort((a, b) => {
    const value = sort === 'date'
      ? new Date(a.due_date).getTime() - new Date(b.due_date).getTime()
      : a.amount - b.amount;
    return ascending ? value : -value;
  }), [bills, filter, search, sort, ascending]);
  const nextDueByBill = new Map(bills.filter((bill) => bill.recurrence_source_id != null).map((bill) => [bill.recurrence_source_id!, bill.due_date]));

  function cycleSort() {
    if (sort === 'date' && ascending) { setAscending(false); return; }
    if (sort === 'date') { setSort('amount'); setAscending(true); return; }
    if (ascending) { setAscending(false); return; }
    setSort('date'); setAscending(true);
  }

  return <>
    <PageHeading eyebrow="BILL MANAGEMENT" title="Bills and payments" subtitle="Keep due dates, payment status and providers in one place."
      action={<Button title="Add bill" icon="Plus" onPress={onAdd} />} />
    <View style={[s.toolbar, compact && s.toolbarCompact]}>
      <SearchField value={search} onChangeText={setSearch} placeholder="Search bills or providers" />
      <Pressable onPress={cycleSort} accessibilityRole="button" style={s.sortButton}>
        <Icon name="SlidersHorizontal" size={15} color={c.navyBlue} />
        <Text style={s.sortText}>Sort: {sort === 'date' ? 'Due date' : 'Amount'} {ascending ? '↑' : '↓'}</Text>
      </Pressable>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
      {filters.map((item) => {
        const count = item === 'All' ? bills.length : bills.filter((bill) => statusOf(bill) === item).length;
        return <Pressable key={item} onPress={() => setFilter(item)} style={[s.filterChip, filter === item && s.filterChipActive]}>
          <Text style={[s.filterText, filter === item && s.filterTextActive]}>{item}</Text><Text style={[s.filterCount, filter === item && s.filterTextActive]}>{count}</Text>
        </Pressable>;
      })}
      <Text style={s.resultCount}>{filtered.length} shown</Text>
    </ScrollView>
    {filtered.length ? <View style={[s.billGrid, compact && s.billGridCompact]}>{filtered.map((bill) => <BillCard key={bill.id} bill={bill} nextDueDate={nextDueByBill.get(bill.id)} compact={compact} paying={payingBillId === bill.id} onEdit={() => onEdit(bill)} onPay={() => onPay(bill)} />)}</View>
      : <Card style={s.emptyCard}><EmptyState tone="dark" icon="ReceiptText" title={bills.length ? 'No matching bills' : 'No bills yet'} description={bills.length ? 'Try another search or clear your filters.' : 'Add a bill to see due dates and payments here.'} action={bills.length ? <Button title="Clear search and filters" variant="secondary" onPress={() => { setSearch(''); setFilter('All'); }} /> : undefined} /></Card>}
  </>;
}

function BillCard({ bill, nextDueDate, compact, paying, onEdit, onPay }: { bill: Bill; nextDueDate?: string; compact: boolean; paying: boolean; onEdit: () => void; onPay: () => void }) {
  const status = statusOf(bill);
  const tone = status === 'Paid' ? 'success' : status === 'Overdue' ? 'danger' : 'warning';
  return <Card style={[s.billCard, compact && s.billCardCompact]}>
    <View style={s.billCardTop}><ProviderIcon category={bill.bill_type} /><Badge label={status} tone={tone} icon={status === 'Paid' ? 'CheckCircle2' : status === 'Overdue' ? 'CircleAlert' : 'Clock3'} /><IconButton icon="Pencil" label={`Edit ${bill.bill_name}`} onPress={onEdit} /></View>
    <Text style={s.billName}>{bill.bill_name}</Text>
    <Text style={s.provider}>{bill.provider || bill.bill_type}</Text>
    <View style={s.amountBlock}><Text style={s.amountLabel}>BILL AMOUNT</Text><Text style={s.amount}>{money(bill.amount)}</Text></View>
    <View style={s.cardFooter}><View><Text style={s.dueLabel}>{status === 'Paid' ? nextDueDate ? 'NEXT DUE DATE' : 'STATUS' : status === 'Overdue' ? 'OVERDUE SINCE' : bill.recurrence_source_id ? 'NEXT DUE DATE' : 'DUE DATE'}</Text><Text style={s.dueDate}>{status === 'Paid' ? nextDueDate ? new Date(nextDueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Paid' : new Date(bill.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text></View>{status !== 'Paid' && <Button title={paying ? 'Sending...' : 'Pay bill'} icon={paying ? undefined : 'ArrowRight'} onPress={onPay} loading={paying} />}</View>
  </Card>;
}

export function BillFormModal({ visible, initial, saving, onClose, onSave }: {
  visible: boolean; initial?: Bill | null; saving: boolean; onClose: () => void; onSave: (values: BillInput, id?: number) => Promise<void>;
}) {
  const [billName, setBillName] = useState('');
  const [category, setCategory] = useState('electricity');
  const [provider, setProvider] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [recurrence, setRecurrence] = useState<NonNullable<Bill['recurrence']>>('none');
  const [error, setError] = useState('');
  React.useEffect(() => {
    if (!visible) return;
    setBillName(initial?.bill_name || ''); setCategory(initial?.bill_type || 'electricity');
    setProvider(initial?.provider || ''); setAmount(initial ? String(initial.amount) : '');
    setDueDate(initial?.due_date ? new Date(initial.due_date).toISOString().slice(0, 10) : ''); setRecurrence(initial?.recurrence || 'none'); setError('');
  }, [visible, initial]);
  const categories: { value: string; label: string; icon: IconName }[] = [
    { value: 'electricity', label: 'Electricity', icon: 'Zap' }, { value: 'water', label: 'Water', icon: 'Droplets' },
    { value: 'internet', label: 'Internet', icon: 'Wifi' }, { value: 'mobile', label: 'Mobile', icon: 'Smartphone' }, { value: 'other', label: 'Other', icon: 'ReceiptText' },
  ];
  async function submit() {
    const value = Number(amount);
    const parsedDate = new Date(`${dueDate}T12:00:00`);
    if (billName.trim().length < 2) { setError('Enter a bill name with at least 2 characters.'); return; }
    if (!Number.isFinite(value) || value <= 0) { setError('Enter an amount greater than zero.'); return; }
    if (!dueDate || Number.isNaN(parsedDate.getTime())) { setError('Enter a valid due date.'); return; }
    setError('');
    try {
      await onSave({ bill_name: billName.trim(), bill_type: category, provider: provider.trim() || null, amount: value, due_date: parsedDate.toISOString(), recurrence }, initial?.id);
    } catch (saveError: any) {
      setError(saveError.message || 'Unable to save this bill. Please try again.');
    }
  }
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={s.modalBackdrop}><View style={s.modalCard}>
      <View style={s.modalHeader}><View><Text style={s.modalTitle}>{initial ? 'Edit bill' : 'Add a bill'}</Text><Text style={s.modalSubtitle}>Add a payment to your bill list.</Text></View><IconButton icon="X" label="Close" onPress={onClose} /></View>
      <TextField label="BILL NAME" value={billName} onChangeText={setBillName} placeholder="Electricity bill" maxLength={100} />
      <Text style={s.categoryLabel}>CATEGORY</Text><View style={s.categoryList}>{categories.map((item) => <Pressable key={item.value} onPress={() => setCategory(item.value)} style={[s.category, category === item.value && s.categoryActive]}><Icon name={item.icon} size={14} color={category === item.value ? c.blue : c.muted} /><Text style={[s.categoryText, category === item.value && s.categoryTextActive]}>{item.label}</Text></Pressable>)}</View>
      <TextField label="PROVIDER (OPTIONAL)" value={provider} onChangeText={setProvider} placeholder="Provider name" maxLength={100} />
      <View style={s.modalRow}><View style={{ flex: 1 }}><TextField label="AMOUNT (INR)" value={amount} onChangeText={setAmount} placeholder="0" keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="DUE DATE" value={dueDate} onChangeText={setDueDate} placeholder="YYYY-MM-DD" /></View></View>
      <Text style={s.categoryLabel}>REPEATS</Text><View style={s.categoryList}>{([{ value: 'none', label: 'One time' }, { value: 'monthly', label: 'Monthly' }, { value: 'quarterly', label: 'Quarterly' }, { value: 'yearly', label: 'Yearly' }] as const).map((item) => <Pressable key={item.value} onPress={() => setRecurrence(item.value)} accessibilityRole="button" accessibilityState={{ selected: recurrence === item.value }} style={[s.category, recurrence === item.value && s.categoryActive]}><Text style={[s.categoryText, recurrence === item.value && s.categoryTextActive]}>{item.label}</Text></Pressable>)}</View>
      {error ? <Text style={s.formError}>{error}</Text> : null}
      <View style={s.modalActions}><Button title="Cancel" variant="ghost" onPress={onClose} /><Button title={initial ? 'Save changes' : 'Add bill'} icon="Check" loading={saving} onPress={submit} /></View>
    </View></View>
  </Modal>;
}

const s = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }, toolbarCompact: { flexDirection: 'column', alignItems: 'stretch' },
  sortButton: { minHeight: 41, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: c.border, backgroundColor: c.white, borderRadius: radius.sm, paddingHorizontal: 12 }, sortText: { color: c.navyBlue, fontSize: 10, fontWeight: '700' },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingBottom: 15 }, filterChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border, backgroundColor: c.white }, filterChipActive: { backgroundColor: c.navy, borderColor: c.navy }, filterText: { color: c.muted, fontSize: 10, fontWeight: '700' }, filterTextActive: { color: c.white }, filterCount: { color: c.faint, fontSize: 9 }, resultCount: { color: c.muted, fontSize: 9, marginLeft: 'auto' },
  billGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 13, paddingBottom: 14 }, billGridCompact: { flexDirection: 'column' }, billCard: { flexBasis: '31%' as any, flexGrow: 1, minWidth: 245, padding: 17, backgroundColor: '#202020', borderColor: '#202020' }, billCardCompact: { minWidth: 0, width: '100%' }, emptyCard: { backgroundColor: '#202020', borderColor: '#202020' }, billCardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  billName: { color: c.white, fontSize: 14, fontWeight: '800', marginTop: 16 }, provider: { color: '#BDBDBD', fontSize: 10, marginTop: 3 }, amountBlock: { paddingVertical: 17, marginTop: 13, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#3D3D3D' }, amountLabel: { color: '#BDBDBD', fontSize: 8, fontWeight: '800', letterSpacing: 0.8 }, amount: { color: c.white, fontSize: 23, fontWeight: '800', marginTop: 5 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, dueLabel: { color: '#BDBDBD', fontSize: 8, fontWeight: '800' }, dueDate: { color: c.white, fontSize: 10, fontWeight: '700', marginTop: 4 },
  modalBackdrop: { flex: 1, padding: 18, backgroundColor: 'rgba(14, 25, 44, 0.48)', justifyContent: 'center', alignItems: 'center' }, modalCard: { width: '100%', maxWidth: 520, maxHeight: '94%', backgroundColor: c.white, borderRadius: 20, padding: 22, overflow: 'scroll' as any }, modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 17 }, modalTitle: { color: c.text, fontSize: 19, fontWeight: '800' }, modalSubtitle: { color: c.muted, fontSize: 10, marginTop: 4 }, modalRow: { flexDirection: 'row', gap: 12 }, modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
  categoryLabel: { color: c.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 }, categoryList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 13 }, category: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: c.border, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 7 }, categoryActive: { backgroundColor: c.blueTint, borderColor: c.accent }, categoryText: { color: c.muted, fontSize: 9, fontWeight: '600' }, categoryTextActive: { color: c.blue, fontWeight: '800' }, formError: { color: c.danger, fontSize: 10, marginBottom: 8 },
});
