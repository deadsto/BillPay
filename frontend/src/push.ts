import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

export async function requestExpoPushToken(): Promise<{ token: string; platform: 'ios' | 'android' }> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    throw new Error('Remote push registration is available in the native iOS and Android apps.');
  }
  let permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') permission = await Notifications.requestPermissionsAsync();
  if (permission.status !== 'granted') throw new Error('Notification permission was not granted on this device.');

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'BillPay updates', importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250], lightColor: '#3978F6',
    });
  }
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID
    || Constants.easConfig?.projectId
    || Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) throw new Error('Set EXPO_PUBLIC_EAS_PROJECT_ID to the EAS project ID before registering this app.');
  const result = await Notifications.getExpoPushTokenAsync({ projectId });
  return { token: result.data, platform: Platform.OS };
}
