import React, { useEffect, useState } from 'react';
import { I18nManager, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as LocalAuthentication from 'expo-local-authentication';
import MainLedgerScreen from './src/screens/MainLedgerScreen';
import AccountDetailScreen from './src/screens/AccountDetailScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { getDb } from './src/db/database';

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

export type RootStackParamList = {
  MainLedger: undefined;
  AccountDetail: { accountId: string; accountName: string };
  Settings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  const [ready, setReady] = useState(false);
  const [unlocked, setUnlocked] = useState(true);

  useEffect(() => {
    (async () => {
      await getDb();
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (hasHardware && isEnrolled) {
        setUnlocked(false);
        const res = await LocalAuthentication.authenticateAsync({
          promptMessage: 'فتح دفتر الحسابات بالبصمة',
          fallbackLabel: 'استخدام رمز PIN',
        });
        if (res.success) setUnlocked(true);
      }
      setReady(true);
    })();
  }, []);

  if (!ready) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.title}>جاري تحميل دفتر الحسابات...</Text>
      </SafeAreaView>
    );
  }

  if (!unlocked) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.title}>التطبيق مقفل</Text>
        <TouchableOpacity
          style={styles.unlockBtn}
          onPress={async () => {
            const res = await LocalAuthentication.authenticateAsync({
              promptMessage: 'تحقق لفتح التطبيق',
            });
            if (res.success) setUnlocked(true);
          }}
        >
          <Text style={styles.unlockText}>فتح بالبصمة</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: '#0F2942' },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Stack.Screen
          name="MainLedger"
          component={MainLedgerScreen}
          options={{ title: 'دفتر الحسابات' }}
        />
        <Stack.Screen
          name="AccountDetail"
          component={AccountDetailScreen}
          options={({ route }) => ({ title: route.params.accountName })}
        />
        <Stack.Screen
          name="Settings"
          component={SettingsScreen}
          options={{ title: 'الإعدادات والإشعارات' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFC' },
  title: { fontSize: 18, fontWeight: '700', color: '#0F172A', marginBottom: 16 },
  unlockBtn: { backgroundColor: '#0F2942', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  unlockText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
