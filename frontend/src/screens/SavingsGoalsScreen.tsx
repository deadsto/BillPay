import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Goal } from '../api';
import { Icon, IconName } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { Badge, Button, Card, EmptyState, PageHeading, TextField } from '../components/ui';
import { colors as c, radius } from '../theme';

const money = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
type GoalInput = Pick<Goal, 'goal_name' | 'target_amount' | 'saved_amount' | 'target_date'>;

export function SavingsGoalsScreen({ goals, compact, saving, onAdd, onContribute }: { goals: Goal[]; compact: boolean; saving: boolean; onAdd: () => void; onContribute: (goal: Goal, amount: number) => Promise<void> }) {
  const [contribution, setContribution] = useState<Goal | null>(null);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const totalSaved = goals.reduce((sum, goal) => sum + goal.saved_amount, 0);
  const totalTarget = goals.reduce((sum, goal) => sum + goal.target_amount, 0);
  const overall = totalTarget > 0 ? totalSaved / totalTarget * 100 : 0;
  const goalIcon = (name: string): IconName => {
    const value = name.toLowerCase();
    if (value.includes('emergency')) return 'ShieldCheck';
    if (value.includes('laptop') || value.includes('tech')) return 'BriefcaseBusiness';
    if (value.includes('vacation') || value.includes('travel')) return 'Gift';
    if (value.includes('education') || value.includes('study')) return 'Landmark';
    return 'Target';
  };
  const sorted = useMemo(() => [...goals].sort((a, b) => (a.status === 'completed' ? 1 : 0) - (b.status === 'completed' ? 1 : 0)), [goals]);

  async function submitContribution() {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) { setError('Enter a contribution greater than zero.'); return; }
    if (contribution && contribution.saved_amount + value > contribution.target_amount) { setError(`This goal needs only ${money(contribution.target_amount - contribution.saved_amount)} more.`); return; }
    setError('');
    try {
      await onContribute(contribution!, value);
      setContribution(null); setAmount('');
    } catch (saveError: any) {
      setError(saveError.message || 'Unable to add this contribution. Please try again.');
    }
  }

  return <>
    <PageHeading eyebrow="PLAN FOR WHAT IS NEXT" title="Savings goals" subtitle="Build steady progress toward the things that matter to you."
      action={<Button title="Create goal" icon="Plus" onPress={onAdd} />} />
    <Card style={[s.overviewCard, compact && s.overviewCompact]}>
      <View style={s.overviewLeft}><View style={s.overviewIcon}><Icon name="Target" size={20} color={c.blue} /></View><View><Text style={s.overviewLabel}>TOTAL SAVED</Text><Text style={s.overviewValue}>{money(totalSaved)}</Text><Text style={s.overviewMeta}>of {money(totalTarget)} across {goals.length} goals</Text></View></View>
      <View style={s.overviewProgress}><View style={s.overviewProgressTop}><Text style={s.overviewLabel}>OVERALL PROGRESS</Text><Text style={s.overviewPercent}>{Math.round(overall)}%</Text></View><ProgressBar value={overall} height={10} /><Text style={s.overviewMeta}>{goals.filter((goal) => goal.status === 'completed').length} completed  ·  {goals.filter((goal) => goal.status !== 'completed').length} in progress</Text></View>
    </Card>
    {sorted.length ? <View style={[s.grid, compact && s.gridCompact]}>{sorted.map((goal) => {
      const percent = Math.min(100, goal.target_amount > 0 ? goal.saved_amount / goal.target_amount * 100 : 0);
      const complete = goal.status === 'completed' || percent >= 100;
      const left = Math.max(0, goal.target_amount - goal.saved_amount);
      return <Card key={goal.id} style={[s.goalCard, compact && s.goalCardCompact]}>
        <View style={s.goalHeader}><View style={s.goalIcon}><Icon name={goalIcon(goal.goal_name)} size={19} color={c.blue} /></View><Badge label={complete ? 'Completed' : goal.status === 'paused' ? 'Paused' : 'In progress'} tone={complete ? 'success' : goal.status === 'paused' ? 'warning' : 'info'} />
        </View>
        <Text style={s.goalName}>{goal.goal_name}</Text>
        <View style={s.goalNumbers}><Text style={s.goalSaved}>{money(goal.saved_amount)}</Text><Text style={s.goalTarget}>of {money(goal.target_amount)}</Text></View>
        <ProgressBar value={percent} color={complete ? c.success : c.blue} height={9} />
        <View style={s.progressMeta}><Text style={s.percent}>{Math.round(percent)}% saved</Text><Text style={s.targetDate}>{goal.target_date ? `Target ${new Date(goal.target_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'No deadline set'}</Text></View>
        <View style={s.goalFooter}>{complete ? <View style={s.completedText}><Icon name="CheckCircle2" size={14} color={c.success} /><Text style={s.completedLabel}>Goal reached</Text></View> : <><Text style={s.remaining}>{money(left)} to go</Text><Button title="Add contribution" icon="Plus" variant="secondary" onPress={() => { setError(''); setAmount(''); setContribution(goal); }} /></>}</View>
      </Card>;
    })}</View> : <Card style={s.goalEmptyCard}><EmptyState tone="dark" icon="Target" title="Start your first goal" description="Set a target and track your progress over time." action={<Button title="Create a savings goal" icon="Plus" onPress={onAdd} />} /></Card>}

    <Modal visible={contribution !== null} transparent animationType="fade" onRequestClose={() => setContribution(null)}>
      <View style={s.modalBackdrop}><View style={s.modalCard}>
        <View style={s.modalTop}><View><Text style={s.modalTitle}>Add contribution</Text><Text style={s.modalSubtitle}>{contribution?.goal_name}</Text></View><Pressable onPress={() => setContribution(null)} accessibilityRole="button" accessibilityLabel="Close"><Icon name="X" size={18} color={c.muted} /></Pressable></View>
        <View style={s.contributionInfo}><Text style={s.contributionInfoLabel}>AMOUNT LEFT TO REACH YOUR GOAL</Text><Text style={s.contributionInfoAmount}>{money(contribution ? Math.max(0, contribution.target_amount - contribution.saved_amount) : 0)}</Text></View>
        <TextField label="CONTRIBUTION AMOUNT (INR)" value={amount} onChangeText={setAmount} placeholder="0" keyboardType="decimal-pad" />
        {error ? <Text style={s.formError}>{error}</Text> : null}
        <View style={s.modalActions}><Button title="Cancel" variant="ghost" onPress={() => setContribution(null)} /><Button title="Add contribution" icon="Check" loading={saving} onPress={submitContribution} /></View>
      </View></View>
    </Modal>
  </>;
}

export function GoalFormModal({ visible, saving, onClose, onSave }: { visible: boolean; saving: boolean; onClose: () => void; onSave: (values: GoalInput) => Promise<void> }) {
  const [name, setName] = useState(''); const [target, setTarget] = useState(''); const [saved, setSaved] = useState('0'); const [date, setDate] = useState(''); const [error, setError] = useState('');
  React.useEffect(() => { if (visible) { setName(''); setTarget(''); setSaved('0'); setDate(''); setError(''); } }, [visible]);
  async function submit() {
    const targetAmount = Number(target); const savedAmount = Number(saved);
    const targetDate = date ? new Date(`${date}T12:00:00`) : null;
    if (name.trim().length < 2) { setError('Enter a goal name with at least 2 characters.'); return; }
    if (!Number.isFinite(targetAmount) || targetAmount <= 0) { setError('Enter a target greater than zero.'); return; }
    if (!Number.isFinite(savedAmount) || savedAmount < 0 || savedAmount > targetAmount) { setError('Saved amount must be between zero and the target.'); return; }
    if (date && (!targetDate || Number.isNaN(targetDate.getTime()))) { setError('Enter a valid target date.'); return; }
    setError('');
    try {
      await onSave({ goal_name: name.trim(), target_amount: targetAmount, saved_amount: savedAmount, target_date: targetDate?.toISOString() || null });
    } catch (saveError: any) {
      setError(saveError.message || 'Unable to create this goal. Please try again.');
    }
  }
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}><View style={s.modalBackdrop}><View style={s.modalCard}>
    <View style={s.modalTop}><View><Text style={s.modalTitle}>Create a savings goal</Text><Text style={s.modalSubtitle}>Choose a target and a date that works for you.</Text></View><Pressable onPress={onClose} accessibilityLabel="Close"><Icon name="X" size={18} color={c.muted} /></Pressable></View>
    <TextField label="GOAL NAME" value={name} onChangeText={setName} placeholder="For example, emergency fund" maxLength={100} />
    <View style={s.modalRow}><View style={{ flex: 1 }}><TextField label="TARGET AMOUNT (INR)" value={target} onChangeText={setTarget} placeholder="0" keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="ALREADY SAVED" value={saved} onChangeText={setSaved} placeholder="0" keyboardType="decimal-pad" /></View></View>
    <TextField label="TARGET DATE (OPTIONAL)" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
    {error ? <Text style={s.formError}>{error}</Text> : null}<View style={s.modalActions}><Button title="Cancel" variant="ghost" onPress={onClose} /><Button title="Create goal" icon="Check" loading={saving} onPress={submit} /></View>
  </View></View></Modal>;
}

const s = StyleSheet.create({
  overviewCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 25, padding: 20, marginBottom: 16, backgroundColor: '#202020', borderColor: '#202020' }, overviewCompact: { flexDirection: 'column', alignItems: 'stretch', gap: 20 }, overviewLeft: { flexDirection: 'row', alignItems: 'center', gap: 13 }, overviewIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.blueTint }, overviewLabel: { color: '#BDBDBD', fontSize: 8, letterSpacing: 0.9, fontWeight: '800' }, overviewValue: { color: c.white, fontSize: 22, fontWeight: '800', marginTop: 4 }, overviewMeta: { color: '#BDBDBD', fontSize: 9, marginTop: 5 }, overviewProgress: { flex: 1, maxWidth: 390 }, overviewProgressTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }, overviewPercent: { color: '#D6D1FF', fontWeight: '800', fontSize: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 13 }, gridCompact: { flexDirection: 'column' }, goalCard: { flexBasis: '47%' as any, flexGrow: 1, minWidth: 270, padding: 19, backgroundColor: '#202020', borderColor: '#202020' }, goalCardCompact: { minWidth: 0, width: '100%' }, goalEmptyCard: { backgroundColor: '#202020', borderColor: '#202020' }, goalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, goalIcon: { width: 42, height: 42, backgroundColor: c.blueTint, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, goalName: { color: c.white, fontSize: 15, fontWeight: '800', marginTop: 16 }, goalNumbers: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 10, marginBottom: 12 }, goalSaved: { color: c.white, fontSize: 21, fontWeight: '800' }, goalTarget: { color: '#BDBDBD', fontSize: 10 }, progressMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 8 }, percent: { color: '#D6D1FF', fontSize: 9, fontWeight: '800' }, targetDate: { color: '#BDBDBD', fontSize: 8 }, goalFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: 1, borderColor: '#3D3D3D', marginTop: 16, paddingTop: 13 }, remaining: { color: '#BDBDBD', fontSize: 9 }, completedText: { flexDirection: 'row', alignItems: 'center', gap: 5 }, completedLabel: { color: c.success, fontSize: 10, fontWeight: '800' },
  modalBackdrop: { flex: 1, padding: 18, backgroundColor: 'rgba(16, 24, 40, 0.48)', justifyContent: 'center', alignItems: 'center' }, modalCard: { width: '100%', maxWidth: 480, borderRadius: 20, backgroundColor: c.white, padding: 22 }, modalTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 }, modalTitle: { color: c.text, fontSize: 19, fontWeight: '800' }, modalSubtitle: { color: c.muted, fontSize: 10, marginTop: 4 }, contributionInfo: { backgroundColor: c.blueTint, borderRadius: radius.md, padding: 14, marginBottom: 13 }, contributionInfoLabel: { color: c.navyBlue, fontSize: 8, fontWeight: '800', letterSpacing: 0.8 }, contributionInfoAmount: { color: c.navy, fontSize: 20, fontWeight: '800', marginTop: 5 }, modalRow: { flexDirection: 'row', gap: 12 }, modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 }, formError: { color: c.danger, fontSize: 10, marginTop: 2 },
});
