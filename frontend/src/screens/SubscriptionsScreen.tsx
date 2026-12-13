import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Subscription, SubscriptionOverview } from '../api';
import { Icon, IconName } from '../components/Icon';
import { Badge, Button, Card, EmptyState, IconButton, PageHeading, SearchField, SectionTitle, TextField } from '../components/ui';
import { colors as c, radius } from '../theme';

const money = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
const dateLabel = (value: string) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
type SubscriptionInput = Pick<Subscription, 'service_name' | 'category' | 'amount' | 'billing_cycle' | 'next_billing_date' | 'is_active'>;

export function SubscriptionsScreen({ data, compact, onAdd, onEdit }: { data: SubscriptionOverview | null; compact: boolean; onAdd: () => void; onEdit: (item: Subscription) => void }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const items = data?.items || [];
  const duplicates = new Set(data?.review_ids || []);
  const filtered = useMemo(() => items.filter((item) => {
    const term = search.trim().toLowerCase();
    const textMatch = !term || `${item.service_name} ${item.category || ''}`.toLowerCase().includes(term);
    const statusMatch = filter === 'All' || item.is_active === (filter === 'Active');
    return textMatch && statusMatch;
  }).sort((a, b) => new Date(a.next_billing_date).getTime() - new Date(b.next_billing_date).getTime()), [items, search, filter]);
  const soon = items.filter((item) => item.is_active && new Date(item.next_billing_date).getTime() >= Date.now() && new Date(item.next_billing_date).getTime() <= Date.now() + 30 * 86400000).sort((a, b) => new Date(a.next_billing_date).getTime() - new Date(b.next_billing_date).getTime());
  const duplicatedItems = items.filter((item) => duplicates.has(item.id));

  return <>
    <PageHeading eyebrow="SUBSCRIPTION GUARD" title="Subscriptions" subtitle="See recurring costs, manage renewals and spot duplicate services."
      action={<Button title="Add subscription" icon="Plus" onPress={onAdd} />} />
    <View style={[s.summaryRow, compact && s.summaryRowCompact]}>
      <Card style={s.summaryCard}><View style={s.summaryHeader}><View style={[s.summaryIcon, { backgroundColor: c.blueTint }]}><Icon name="RefreshCw" size={17} color={c.blue} /></View><Text style={s.summaryLabel}>MONTHLY COST</Text></View><Text style={s.summaryValue}>{money(data?.monthly_total || 0)}</Text><Text style={s.summaryNote}>Normalized from active plans</Text></Card>
      <Card style={s.summaryCard}><View style={s.summaryHeader}><View style={[s.summaryIcon, { backgroundColor: c.purpleTint }]}><Icon name="CalendarDays" size={17} color={c.purple} /></View><Text style={s.summaryLabel}>YEARLY COST</Text></View><Text style={s.summaryValue}>{money(data?.yearly_total || 0)}</Text><Text style={s.summaryNote}>Estimated annual recurring spend</Text></Card>
      <Card style={s.summaryCard}><View style={s.summaryHeader}><View style={[s.summaryIcon, { backgroundColor: c.successTint }]}><Icon name="CheckCircle2" size={17} color={c.success} /></View><Text style={s.summaryLabel}>ACTIVE PLANS</Text></View><Text style={s.summaryValue}>{items.filter((item) => item.is_active).length}</Text><Text style={s.summaryNote}>{soon.length} renewal{soon.length === 1 ? '' : 's'} in 30 days</Text></Card>
    </View>
    {duplicatedItems.length > 0 && <View style={s.duplicateWarning}><View style={s.duplicateIcon}><Icon name="CircleAlert" size={16} color={c.warning} /></View><View style={{ flex: 1 }}><Text style={s.duplicateTitle}>Possible duplicate subscriptions</Text><Text style={s.duplicateDescription}>Review these services to make sure you are not paying twice: {duplicatedItems.map((item) => item.service_name).join(', ')}.</Text></View><Badge label={`${duplicatedItems.length} to review`} tone="warning" /></View>}
    <View style={[s.columns, compact && s.columnsCompact]}>
      <Card style={s.listCard}>
        <SectionTitle tone="dark" title="Your services" subtitle={`${filtered.length} subscriptions`} />
        <View style={s.controls}><SearchField value={search} onChangeText={setSearch} placeholder="Search subscriptions" /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{(['All', 'Active', 'Inactive'] as const).map((item) => <Pressable key={item} onPress={() => setFilter(item)} style={[s.filter, filter === item && s.filterActive]}><Text style={[s.filterText, filter === item && s.filterTextActive]}>{item}</Text></Pressable>)}</ScrollView></View>
        {filtered.length ? <View style={[s.serviceGrid, compact && s.serviceGridCompact]}>{filtered.map((item) => <SubscriptionCard key={item.id} item={item} duplicate={duplicates.has(item.id)} compact={compact} onEdit={() => onEdit(item)} />)}</View>
          : <EmptyState tone="dark" icon="RefreshCw" title={items.length ? 'No matching services' : 'No subscriptions yet'} description={items.length ? 'Try a different search or status filter.' : 'Add a recurring service to start tracking renewal costs.'} />}
      </Card>
      <Card style={s.timelineCard}>
        <SectionTitle tone="dark" title="Renewal timeline" subtitle="Active renewals in the next 30 days" />
        {soon.length ? <View style={s.timeline}>{soon.map((item, index) => <View key={item.id} style={s.timelineRow}>
          <View style={s.timelineRail}><View style={[s.timelineDot, index === 0 && s.timelineDotActive]} />{index < soon.length - 1 && <View style={s.timelineLine} />}</View>
          <View style={s.timelineContent}><Text style={s.renewalName}>{item.service_name}</Text><Text style={s.renewalDate}>{dateLabel(item.next_billing_date)}  ·  {item.billing_cycle}</Text></View><Text style={s.renewalAmount}>{money(item.amount)}</Text>
        </View>)}</View> : <EmptyState tone="dark" icon="CalendarClock" title="No near-term renewals" description="Active subscriptions renewing in 30 days will appear here." />}
      </Card>
    </View>
  </>;
}

function SubscriptionCard({ item, duplicate, compact, onEdit }: { item: Subscription; duplicate: boolean; compact: boolean; onEdit: () => void }) {
  const serviceIcon = serviceGlyph(item.service_name);
  return <Card style={[s.serviceCard, compact && s.serviceCardCompact]}>
    <View style={s.serviceTop}><View style={[s.serviceIcon, !item.is_active && s.serviceIconInactive]}><Icon name={serviceIcon} size={18} color={item.is_active ? c.blue : c.muted} /></View><View style={{ flex: 1 }}><Text style={s.serviceName} numberOfLines={1}>{item.service_name}</Text><Text style={s.serviceCategory}>{item.category || 'Subscription'}</Text></View><IconButton icon="Pencil" label={`Edit ${item.service_name}`} onPress={onEdit} /></View>
    <View style={s.serviceCostRow}><Text style={s.serviceCost}>{money(item.amount)}</Text><Text style={s.serviceCycle}>/ {item.billing_cycle === 'yearly' ? 'year' : item.billing_cycle === 'quarterly' ? 'quarter' : 'month'}</Text></View>
    <View style={s.serviceBottom}><View><Text style={s.renewalLabel}>NEXT RENEWAL</Text><Text style={s.renewalValue}>{dateLabel(item.next_billing_date)}</Text></View><View style={s.badgeStack}>{duplicate && <Badge label="Review duplicate" tone="warning" />}<Badge label={item.is_active ? 'Active' : 'Inactive'} tone={item.is_active ? 'success' : 'neutral'} /></View></View>
  </Card>;
}

function serviceGlyph(service: string): IconName {
  const name = service.toLowerCase();
  if (name.includes('music') || name.includes('spotify')) return 'Music2';
  if (name.includes('video') || name.includes('youtube') || name.includes('netflix') || name.includes('prime')) return 'Tv';
  if (name.includes('cloud') || name.includes('storage')) return 'Cloud';
  if (name.includes('gym') || name.includes('fitness')) return 'Activity';
  return 'CreditCard';
}

export function SubscriptionFormModal({ visible, initial, saving, onClose, onSave }: {
  visible: boolean; initial?: Subscription | null; saving: boolean; onClose: () => void; onSave: (values: SubscriptionInput, id?: number) => Promise<void>;
}) {
  const [name, setName] = useState(''); const [category, setCategory] = useState('entertainment');
  const [amount, setAmount] = useState(''); const [cycle, setCycle] = useState<Subscription['billing_cycle']>('monthly');
  const [renewal, setRenewal] = useState(''); const [active, setActive] = useState(true); const [error, setError] = useState('');
  React.useEffect(() => {
    if (!visible) return;
    setName(initial?.service_name || ''); setCategory(initial?.category || 'entertainment'); setAmount(initial ? String(initial.amount) : '');
    setCycle(initial?.billing_cycle || 'monthly'); setRenewal(initial?.next_billing_date ? new Date(initial.next_billing_date).toISOString().slice(0, 10) : '');
    setActive(initial?.is_active ?? true); setError('');
  }, [visible, initial]);
  async function submit() {
    const value = Number(amount); const parsed = new Date(`${renewal}T12:00:00`);
    if (name.trim().length < 2) { setError('Enter a service name with at least 2 characters.'); return; }
    if (!Number.isFinite(value) || value <= 0) { setError('Enter an amount greater than zero.'); return; }
    if (!renewal || Number.isNaN(parsed.getTime())) { setError('Enter a valid renewal date.'); return; }
    setError('');
    try {
      await onSave({ service_name: name.trim(), category: category.trim() || null, amount: value, billing_cycle: cycle, next_billing_date: parsed.toISOString(), is_active: active }, initial?.id);
    } catch (saveError: any) {
      setError(saveError.message || 'Unable to save this subscription. Please try again.');
    }
  }
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}><View style={s.modalBackdrop}><View style={s.modalCard}>
    <View style={s.modalHeader}><View><Text style={s.modalTitle}>{initial ? 'Edit subscription' : 'Add subscription'}</Text><Text style={s.modalSubtitle}>Add a recurring service to your list.</Text></View><IconButton icon="X" label="Close" onPress={onClose} /></View>
    <TextField label="SERVICE NAME" value={name} onChangeText={setName} placeholder="Streaming service" maxLength={100} />
    <TextField label="CATEGORY" value={category} onChangeText={setCategory} placeholder="Entertainment" maxLength={50} />
    <View style={s.modalRow}><View style={{ flex: 1 }}><TextField label="AMOUNT (INR)" value={amount} onChangeText={setAmount} placeholder="0" keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="NEXT RENEWAL" value={renewal} onChangeText={setRenewal} placeholder="YYYY-MM-DD" /></View></View>
    <Text style={s.fieldLabel}>BILLING CYCLE</Text><View style={s.cycleRow}>{(['monthly', 'quarterly', 'yearly'] as const).map((item) => <Pressable key={item} onPress={() => setCycle(item)} style={[s.cycleChip, cycle === item && s.cycleChipActive]}><Text style={[s.cycleText, cycle === item && s.cycleTextActive]}>{item}</Text></Pressable>)}</View>
    {initial && <Pressable onPress={() => setActive(!active)} style={s.activeToggle}><View style={[s.checkBox, active && s.checkBoxActive]}>{active && <Icon name="Check" size={12} color={c.white} />}</View><Text style={s.activeToggleText}>Subscription is active</Text></Pressable>}
    {error ? <Text style={s.formError}>{error}</Text> : null}<View style={s.modalActions}><Button title="Cancel" variant="ghost" onPress={onClose} /><Button title={initial ? 'Save changes' : 'Add service'} icon="Check" loading={saving} onPress={submit} /></View>
  </View></View></Modal>;
}

const s = StyleSheet.create({
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 14 }, summaryRowCompact: { flexWrap: 'wrap' }, summaryCard: { flex: 1, minWidth: 165, padding: 16, backgroundColor: '#202020', borderColor: '#202020' }, summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 }, summaryIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, summaryLabel: { color: '#BDBDBD', fontSize: 8, letterSpacing: 0.8, fontWeight: '800' }, summaryValue: { color: c.white, fontSize: 21, fontWeight: '800', marginTop: 13 }, summaryNote: { color: '#BDBDBD', fontSize: 9, marginTop: 4 },
  duplicateWarning: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: radius.md, backgroundColor: c.warningTint, marginBottom: 14 }, duplicateIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: c.white, alignItems: 'center', justifyContent: 'center' }, duplicateTitle: { color: '#885819', fontSize: 10, fontWeight: '800' }, duplicateDescription: { color: '#8A714C', fontSize: 9, lineHeight: 14, marginTop: 3 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 }, columnsCompact: { flexDirection: 'column' }, listCard: { flex: 1.4, minWidth: 0, padding: 17, backgroundColor: '#202020', borderColor: '#202020' }, timelineCard: { flex: 0.8, minWidth: 245, padding: 17, backgroundColor: '#202020', borderColor: '#202020' },
  controls: { gap: 9, marginBottom: 13 }, filters: { flexDirection: 'row', gap: 6 }, filter: { borderWidth: 1, borderColor: '#454545', backgroundColor: '#2B2B2B', paddingHorizontal: 11, paddingVertical: 7, borderRadius: radius.pill }, filterActive: { backgroundColor: c.blue, borderColor: c.blue }, filterText: { color: '#D0D0D0', fontSize: 9, fontWeight: '700' }, filterTextActive: { color: c.white },
  serviceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, serviceGridCompact: { flexDirection: 'column' }, serviceCard: { flexBasis: '47%' as any, flexGrow: 1, minWidth: 235, padding: 14, backgroundColor: '#292929', borderColor: '#383838', shadowOpacity: 0.02 }, serviceCardCompact: { minWidth: 0, width: '100%' }, serviceTop: { flexDirection: 'row', alignItems: 'center', gap: 9 }, serviceIcon: { width: 37, height: 37, borderRadius: 12, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center' }, serviceIconInactive: { backgroundColor: '#383838' }, serviceName: { color: c.white, fontSize: 11, fontWeight: '800' }, serviceCategory: { color: '#BDBDBD', fontSize: 9, marginTop: 3 }, serviceCostRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 16 }, serviceCost: { color: c.white, fontSize: 22, fontWeight: '800' }, serviceCycle: { color: '#BDBDBD', fontSize: 9, marginLeft: 4 }, serviceBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, borderTopWidth: 1, borderColor: '#444444', paddingTop: 12, marginTop: 13 }, renewalLabel: { color: '#BDBDBD', fontSize: 7, letterSpacing: 0.8, fontWeight: '800' }, renewalValue: { color: '#D6D1FF', fontSize: 9, fontWeight: '700', marginTop: 4 }, badgeStack: { alignItems: 'flex-end', gap: 5 },
  timeline: { paddingTop: 4 }, timelineRow: { minHeight: 61, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, timelineRail: { width: 14, alignItems: 'center', alignSelf: 'stretch' }, timelineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#737373', marginTop: 3, zIndex: 1 }, timelineDotActive: { backgroundColor: c.blue, shadowColor: c.blue, shadowOpacity: 0.3, shadowRadius: 5 }, timelineLine: { flex: 1, width: 1, backgroundColor: '#444444' }, timelineContent: { flex: 1 }, renewalName: { color: c.white, fontSize: 10, fontWeight: '800' }, renewalDate: { color: '#BDBDBD', fontSize: 8, marginTop: 4 }, renewalAmount: { color: c.white, fontSize: 9, fontWeight: '800' },
  modalBackdrop: { flex: 1, padding: 18, backgroundColor: 'rgba(10, 27, 20, 0.48)', justifyContent: 'center', alignItems: 'center' }, modalCard: { width: '100%', maxWidth: 490, backgroundColor: c.white, borderRadius: 20, padding: 22 }, modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }, modalTitle: { color: c.text, fontSize: 19, fontWeight: '800' }, modalSubtitle: { color: c.muted, fontSize: 10, marginTop: 4 }, modalRow: { flexDirection: 'row', gap: 12 }, fieldLabel: { color: c.muted, fontSize: 10, fontWeight: '700', marginBottom: 8 }, cycleRow: { flexDirection: 'row', gap: 7, marginBottom: 13 }, cycleChip: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: c.border, borderRadius: radius.sm, paddingVertical: 9 }, cycleChipActive: { backgroundColor: c.blueTint, borderColor: c.accent }, cycleText: { color: c.muted, fontSize: 9, fontWeight: '700', textTransform: 'capitalize' }, cycleTextActive: { color: c.blue }, activeToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 6 }, checkBox: { width: 18, height: 18, borderWidth: 1, borderColor: c.border, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }, checkBoxActive: { backgroundColor: c.blue, borderColor: c.blue }, activeToggleText: { color: c.text, fontSize: 10, fontWeight: '600' }, formError: { color: c.danger, fontSize: 10, marginBottom: 8 }, modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
});
