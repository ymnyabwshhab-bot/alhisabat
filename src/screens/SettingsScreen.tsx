import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { exportDatabaseAsJson } from '../db/database';
import { EffectiveNotificationMode } from '../services/notifications';

export default function SettingsScreen() {
  const [mode, setMode] = useState<EffectiveNotificationMode>('both');
  const [template, setTemplate] = useState(
    'الأخ {client_name} المحترم، تم قيد مبلغ {amount} {currency} ({type}) عن: {note} بتاريخ {date}. الرصيد: {new_balance}.'
  );

  const handleBackupExport = async () => {
    try {
      const json = await exportDatabaseAsJson();
      const path = `${FileSystem.documentDirectory}daftar_backup_${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(path, json);
      await Sharing.shareAsync(path);
    } catch {
      Alert.alert('خطأ', 'تعذر إنشاء النسخة الاحتياطية');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, gap: 16 }}>
      <View style={styles.card}>
        <Text style={styles.heading}>إعدادات الإشعارات التلقائية</Text>
        {(
          [
            { id: 'off', label: 'إيقاف' },
            { id: 'sms', label: 'رسالة نصية SMS تلقائية في الخلفية' },
            { id: 'whatsapp', label: 'رسالة واتساب تلقائية' },
            { id: 'both', label: 'إرسال الاثنين معاً' },
          ] as const
        ).map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[styles.optionBtn, mode === item.id && styles.optionActive]}
            onPress={() => setMode(item.id)}
          >
            <Text style={[styles.optionText, mode === item.id && { color: '#FFFFFF' }]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}

        <Text style={styles.label}>قالب الرسالة العربية</Text>
        <TextInput
          style={styles.textarea}
          multiline
          value={template}
          onChangeText={setTemplate}
          textAlign="right"
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>النسخ الاحتياطي والاستعادة</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={handleBackupExport}>
          <Text style={styles.primaryBtnText}>تصدير ومشاركة نسخة احتياطية JSON</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 10, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', gap: 10 },
  heading: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  optionBtn: { padding: 12, borderRadius: 8, backgroundColor: '#F1F5F9' },
  optionActive: { backgroundColor: '#0F2942' },
  optionText: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginTop: 8 },
  textarea: { backgroundColor: '#F1F5F9', borderRadius: 8, padding: 12, minHeight: 90, fontSize: 13 },
  primaryBtn: { backgroundColor: '#0F2942', padding: 14, borderRadius: 8, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
