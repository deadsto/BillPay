import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChatMessage } from '../api';
import { Icon } from '../components/Icon';
import { Badge, Button, Card, PageHeading, TextField } from '../components/ui';
import { colors as c, radius } from '../theme';

const suggestions = [
  'What bills are due next?',
  'How much do I spend on subscriptions?',
  'How are my savings goals progressing?',
];

export function AssistantScreen({ messages, loading, error, onSend, initialQuestion }: {
  messages: ChatMessage[]; loading: boolean; error: string; onSend: (message: string) => Promise<void>; initialQuestion?: string;
}) {
  const [draft, setDraft] = useState('');
  useEffect(() => { if (initialQuestion) setDraft(initialQuestion); }, [initialQuestion]);
  async function submit(text = draft) {
    const clean = text.trim();
    if (!clean || loading) return;
    setDraft('');
    await onSend(clean);
  }
  return <>
    <PageHeading eyebrow="BILLPAY INTELLIGENCE" title="AI financial assistant" subtitle="Ask questions about your bills, spending and savings. Answers use your account data." />
    <Card style={s.chatCard}>
      <View style={s.chatHeader}><View style={s.assistantIcon}><Icon name="Sparkles" size={18} color={c.white} /></View><View style={{ flex: 1 }}><Text style={s.chatTitle}>BillPay assistant</Text><Text style={s.chatStatus}>Connected to your financial data</Text></View><Badge label="Private session" icon="ShieldCheck" tone="success" /></View>
      <ScrollView style={s.messages} contentContainerStyle={s.messageList}>
        {!messages.length && <View style={s.welcomeBlock}><View style={s.welcomeMark}><Icon name="MessageCircle" size={21} color={c.blue} /></View><Text style={s.welcomeTitle}>What would you like to understand?</Text><Text style={s.welcomeText}>Try a question below. BillPay sends it to the existing financial assistant and uses your account data to answer.</Text></View>}
        {messages.map((message) => <View key={message.id} style={[s.messageRow, message.role === 'user' && s.userMessageRow]}>
          {message.role === 'assistant' && <View style={s.miniAssistant}><Icon name="Sparkles" size={13} color={c.blue} /></View>}
          <View style={[s.bubble, message.role === 'user' ? s.userBubble : s.assistantBubble]}>
            {message.role === 'assistant' && <Text style={s.messageLabel}>BILLPAY ASSISTANT</Text>}
            <Text style={[s.messageText, message.role === 'user' && s.userText]}>{message.content}</Text>
          </View>
          {message.role === 'user' && <View style={s.miniUser}><Icon name="UserRound" size={13} color={c.white} /></View>}
        </View>)}
        {loading && <View style={s.messageRow}><View style={s.miniAssistant}><Icon name="Sparkles" size={13} color={c.blue} /></View><View style={[s.bubble, s.assistantBubble, s.thinking]}><ActivityIndicator size="small" color={c.blue} /><Text style={s.thinkingText}>Reviewing your account data...</Text></View></View>}
        {error ? <View style={s.inlineError}><Icon name="CircleAlert" size={15} color={c.danger} /><Text style={s.inlineErrorText}>{error}</Text></View> : null}
      </ScrollView>
      {!messages.length && <View style={s.suggestions}><Text style={s.suggestionLabel}>SUGGESTED QUESTIONS</Text><View style={s.suggestionWrap}>{suggestions.map((question) => <Pressable key={question} disabled={loading} onPress={() => submit(question)} style={({ pressed }) => [s.suggestionChip, pressed && s.suggestionPressed]}><Text style={s.suggestionText}>{question}</Text><Icon name="ArrowUpRight" size={13} color={c.blue} /></Pressable>)}</View></View>}
      <View style={s.composer}><TextField value={draft} onChangeText={setDraft} placeholder="Ask about your money..." multiline maxLength={4000} onSubmitEditing={() => submit()} /><Button title="Send" icon="Send" onPress={() => submit()} disabled={!draft.trim() || loading} loading={loading} style={s.sendButton} /></View>
      <Text style={s.disclaimer}>BillPay provides informational guidance only. It does not initiate payments.</Text>
    </Card>
  </>;
}

const s = StyleSheet.create({
  chatCard: { width: '100%', maxWidth: 910, alignSelf: 'center', padding: 0, overflow: 'hidden', backgroundColor: '#202020', borderColor: '#202020' },
  chatHeader: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 19, borderBottomWidth: 1, borderColor: '#3D3D3D' },
  assistantIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' }, chatTitle: { color: c.white, fontSize: 12, fontWeight: '800' }, chatStatus: { color: '#BDBDBD', fontSize: 9, marginTop: 3 },
  messages: { minHeight: 235, maxHeight: 430 }, messageList: { padding: 19, gap: 14 }, welcomeBlock: { alignItems: 'center', paddingVertical: 25, paddingHorizontal: 15 }, welcomeMark: { width: 46, height: 46, backgroundColor: c.blueTint, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, welcomeTitle: { color: c.white, fontSize: 15, fontWeight: '800', marginTop: 12 }, welcomeText: { maxWidth: 430, color: '#BDBDBD', fontSize: 10, lineHeight: 16, textAlign: 'center', marginTop: 5 },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 7 }, userMessageRow: { justifyContent: 'flex-end' }, miniAssistant: { width: 25, height: 25, borderRadius: 9, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center' }, miniUser: { width: 25, height: 25, borderRadius: 9, backgroundColor: c.navyBlue, alignItems: 'center', justifyContent: 'center' },
  bubble: { maxWidth: '80%', borderRadius: 14, paddingHorizontal: 13, paddingVertical: 10 }, assistantBubble: { borderTopLeftRadius: 4, backgroundColor: '#2B2B2B' }, userBubble: { borderTopRightRadius: 4, backgroundColor: c.blue }, messageLabel: { color: '#B5A9FF', fontSize: 7, fontWeight: '900', letterSpacing: 0.9, marginBottom: 5 }, messageText: { color: c.white, fontSize: 11, lineHeight: 17 }, userText: { color: c.white },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 8 }, thinkingText: { color: c.muted, fontSize: 10 }, inlineError: { flexDirection: 'row', gap: 7, alignItems: 'center', padding: 10, backgroundColor: c.dangerTint, borderRadius: 10 }, inlineErrorText: { color: c.danger, fontSize: 10, flex: 1 },
  suggestions: { borderTopWidth: 1, borderColor: '#3D3D3D', paddingHorizontal: 19, paddingTop: 13, paddingBottom: 14 }, suggestionLabel: { color: '#BDBDBD', fontSize: 8, fontWeight: '800', letterSpacing: 0.9, marginBottom: 8 }, suggestionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, suggestionChip: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: '#454545', backgroundColor: '#2B2B2B', paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.pill }, suggestionPressed: { backgroundColor: '#38334F' }, suggestionText: { color: c.white, fontSize: 9, fontWeight: '600' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderTopWidth: 1, borderColor: '#3D3D3D', padding: 14 }, sendButton: { minWidth: 88, marginBottom: 12 }, disclaimer: { color: '#AFAFAF', fontSize: 8, textAlign: 'center', paddingBottom: 12, marginTop: -5 },
});
