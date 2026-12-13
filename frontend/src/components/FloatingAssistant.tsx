import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { ChatMessage } from '../api';
import { BillPayMark, bodyFontFamily, brandFontFamily, mediumFontFamily } from './BillPayLogo';
import { Icon } from './Icon';
import { colors as c } from '../theme';

const suggestedQuestions = [
  'What bills are due soon?',
  'How much are my subscriptions?',
  'How are my savings goals doing?',
];

export function FloatingAssistant({ messages, loading, error, onSend, onOpenFullAssistant }: {
  messages: ChatMessage[];
  loading: boolean;
  error: string;
  onSend: (message: string) => Promise<void>;
  onOpenFullAssistant: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const compact = width < 760;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');
  const listRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (open) listRef.current?.scrollToEnd({ animated: true });
  }, [messages, loading, open]);

  async function submit(message = draft) {
    const clean = message.trim();
    if (!clean || loading) return;
    setLastQuestion(clean);
    setDraft('');
    await onSend(clean);
  }

  const panelHeight = Math.min(520, Math.max(340, height - (compact ? 190 : 120)));
  return <View pointerEvents="box-none" style={[s.anchor, compact ? s.anchorCompact : s.anchorWide]}>
    {open && <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[s.panel, { width: compact ? Math.max(0, width - 24) : 370, height: panelHeight }]}>
        <View style={s.header}>
          <BillPayMark size={34} />
          <View style={s.headerCopy}><Text style={s.headerTitle}>BillPay assistant</Text><View style={s.statusRow}><View style={s.onlineDot} /><Text style={s.headerStatus}>Uses your private account data</Text></View></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Open full AI assistant" onPress={onOpenFullAssistant} style={s.headerAction}><Icon name="ArrowUpRight" size={17} color={c.muted} /></Pressable>
        </View>

        <ScrollView ref={listRef} style={s.messages} contentContainerStyle={s.messageList} keyboardShouldPersistTaps="handled">
          {!messages.length && <View style={s.welcome}>
            <View style={s.sparkleTile}><Icon name="Sparkles" size={19} color={c.blue} /></View>
            <Text style={s.welcomeTitle}>A clearer answer, from your data.</Text>
            <Text style={s.welcomeCopy}>Ask about bills, recurring costs, payments, or savings goals.</Text>
            <View style={s.suggestions}>{suggestedQuestions.map((question) => <Pressable key={question} disabled={loading} onPress={() => void submit(question)} style={({ pressed }) => [s.suggestion, pressed && s.suggestionPressed]}>
              <Text style={s.suggestionText}>{question}</Text><Icon name="ArrowRight" size={13} color={c.blue} />
            </Pressable>)}</View>
          </View>}
          {messages.map((message) => <View key={message.id} style={[s.messageRow, message.role === 'user' && s.userRow]}>
            {message.role === 'assistant' && <View style={s.miniMark}><BillPayMark size={20} /></View>}
            <View style={[s.bubble, message.role === 'user' ? s.userBubble : s.assistantBubble]}>
              {message.role === 'assistant' && <Text style={s.assistantLabel}>BILLPAY</Text>}
              <Text style={[s.messageText, message.role === 'user' && s.userText]}>{message.content}</Text>
            </View>
          </View>)}
          {loading && <View style={s.loadingRow}><ActivityIndicator size="small" color={c.blue} /><Text style={s.loadingText}>Checking your account…</Text></View>}
          {error ? <View style={s.errorBox}><Icon name="CircleAlert" size={15} color={c.danger} /><Text style={s.errorText}>{error}</Text>
            {lastQuestion ? <Pressable onPress={() => void submit(lastQuestion)} disabled={loading}><Text style={s.retryText}>Retry</Text></Pressable> : null}
          </View> : null}
        </ScrollView>

        <View style={s.composer}>
          <TextInput value={draft} onChangeText={setDraft} placeholder="Ask BillPay…" placeholderTextColor={c.faint}
            style={s.input} multiline maxLength={1200} editable={!loading} returnKeyType="send" blurOnSubmit
            onSubmitEditing={() => void submit()} accessibilityLabel="Ask the BillPay assistant" />
          <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!draft.trim() || loading}
            onPress={() => void submit()} style={[s.sendButton, (!draft.trim() || loading) && s.sendDisabled]}>
            {loading ? <ActivityIndicator size="small" color={c.white} /> : <Icon name="Send" size={16} color={c.white} />}
          </Pressable>
        </View>
        <Text style={s.disclaimer}>Informational only · BillPay never initiates payments</Text>
      </View>
    </KeyboardAvoidingView>}

    <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Close BillPay assistant' : 'Open BillPay assistant'}
      accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} style={({ pressed }) => [s.launcher, pressed && s.launcherPressed]}>
      <Icon name={open ? 'X' : 'MessageCircle'} size={22} color={c.white} />
      {!open && <View style={s.launcherSpark}><Icon name="Sparkles" size={10} color={c.navy} /></View>}
    </Pressable>
  </View>;
}

const s = StyleSheet.create({
  anchor: { position: 'absolute', zIndex: 50, elevation: 18, alignItems: 'flex-end' },
  anchorWide: { right: 20, bottom: 20 },
  anchorCompact: { right: 12, bottom: 78 },
  panel: { backgroundColor: c.white, borderRadius: 20, borderWidth: 1, borderColor: c.border, overflow: 'hidden', marginBottom: 12,
    shadowColor: '#111827', shadowOpacity: 0.2, shadowRadius: 26, shadowOffset: { width: 0, height: 10 }, elevation: 14 },
  header: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15, borderBottomWidth: 1, borderColor: c.border },
  headerCopy: { flex: 1 }, headerTitle: { color: c.text, fontFamily: brandFontFamily, fontSize: 13, fontWeight: '800' },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 }, headerStatus: { color: c.muted, fontFamily: bodyFontFamily, fontSize: 9 }, onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.success, marginRight: 5 },
  headerAction: { width: 32, height: 32, borderRadius: 10, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' },
  messages: { flex: 1 }, messageList: { padding: 14, gap: 12, flexGrow: 1, justifyContent: 'flex-end' },
  welcome: { alignItems: 'center', paddingVertical: 12 }, sparkleTile: { width: 39, height: 39, backgroundColor: c.blueTint, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  welcomeTitle: { color: c.text, fontFamily: brandFontFamily, fontSize: 14, fontWeight: '800', textAlign: 'center', marginTop: 11 },
  welcomeCopy: { color: c.muted, fontFamily: bodyFontFamily, fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 5, maxWidth: 260 },
  suggestions: { width: '100%', gap: 7, marginTop: 14 },
  suggestion: { minHeight: 38, borderWidth: 1, borderColor: c.border, borderRadius: 11, backgroundColor: c.background, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  suggestionPressed: { backgroundColor: c.blueTint, borderColor: c.blue }, suggestionText: { flex: 1, color: c.navyBlue, fontFamily: mediumFontFamily, fontSize: 10, fontWeight: '600' },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 }, userRow: { justifyContent: 'flex-end' }, miniMark: { width: 23, height: 23, borderRadius: 8, backgroundColor: c.blueTint, alignItems: 'center', justifyContent: 'center' },
  bubble: { maxWidth: '84%', borderRadius: 14, paddingHorizontal: 11, paddingVertical: 9 }, assistantBubble: { backgroundColor: c.background, borderTopLeftRadius: 4 }, userBubble: { backgroundColor: c.blue, borderTopRightRadius: 4 },
  assistantLabel: { color: c.blue, fontFamily: mediumFontFamily, fontSize: 7, fontWeight: '900', letterSpacing: 0.7, marginBottom: 4 }, messageText: { color: c.text, fontFamily: bodyFontFamily, fontSize: 10, lineHeight: 16 }, userText: { color: c.white },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 }, loadingText: { color: c.muted, fontSize: 10 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 9, borderRadius: 10, backgroundColor: c.dangerTint }, errorText: { flex: 1, color: c.danger, fontSize: 9, lineHeight: 13 }, retryText: { color: c.danger, fontSize: 9, fontWeight: '800' },
  composer: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, paddingVertical: 8, borderTopWidth: 1, borderColor: c.border },
  input: { flex: 1, maxHeight: 80, minHeight: 38, paddingHorizontal: 11, paddingVertical: 9, borderRadius: 11, backgroundColor: c.background, color: c.text, fontFamily: bodyFontFamily, fontSize: 11, textAlignVertical: 'center' },
  sendButton: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.blue }, sendDisabled: { opacity: 0.45 },
  disclaimer: { color: c.faint, textAlign: 'center', fontSize: 8, paddingBottom: 9 },
  launcher: { width: 58, height: 58, borderRadius: 20, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: c.white,
    shadowColor: '#111827', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8 }, launcherPressed: { transform: [{ scale: 0.96 }] },
  launcherSpark: { position: 'absolute', top: 7, right: 7, width: 17, height: 17, borderRadius: 9, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.white },
});
