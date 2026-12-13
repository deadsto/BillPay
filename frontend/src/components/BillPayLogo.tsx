import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

const brandPurple = '#4338CA';
const brandOrange = '#F59E0B';

export function BillPayMark({ size = 38 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 40 40" accessibilityLabel="BillPay logo mark">
    <Circle cx="19" cy="21" r="18" fill={brandPurple} />
    <Circle cx="32" cy="7" r="5" fill={brandOrange} />
    <Path d="M12 13h14M12 18h14M24 18c0 4-2 6-7 6h-4l11 10" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

export function BillPayLogo({ size = 'medium', light = false, tagline = false, markOnly = false }: {
  size?: 'small' | 'medium' | 'large';
  light?: boolean;
  tagline?: boolean;
  markOnly?: boolean;
}) {
  const markSize = size === 'large' ? 48 : size === 'small' ? 29 : 38;
  const wordSize = size === 'large' ? 29 : size === 'small' ? 18 : 23;
  return <View style={s.row}>
    <BillPayMark size={markSize} />
    {!markOnly && <View>
      <Text accessibilityLabel="BillPay" style={[s.wordmark, { fontSize: wordSize }, light && s.wordmarkLight]}>
        <Text style={light ? s.lightBill : s.darkBill}>bill</Text><Text style={s.purplePay}>pay</Text><Text style={s.orangeDot}>.</Text>
      </Text>
      {tagline && <Text style={[s.tagline, light && s.taglineLight]}>PERSONAL FINANCE</Text>}
    </View>}
  </View>;
}

export const bodyFontFamily = 'BillPayPoppinsRegular';
export const mediumFontFamily = 'BillPayPoppinsSemiBold';
export const brandFontFamily = 'BillPayPoppinsExtraBold';
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  wordmark: { fontFamily: brandFontFamily, fontWeight: '900', letterSpacing: -1.25, lineHeight: 31 },
  wordmarkLight: { lineHeight: 31 },
  darkBill: { color: '#111827' }, lightBill: { color: '#FFFFFF' },
  purplePay: { color: brandPurple }, orangeDot: { color: brandOrange },
  tagline: { color: '#6B7280', fontFamily: brandFontFamily, fontSize: 7, fontWeight: '800', letterSpacing: 1.15, marginTop: -1 },
  taglineLight: { color: '#CBD5E1' },
});
