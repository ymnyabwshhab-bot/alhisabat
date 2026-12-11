import React, { useCallback, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  Bell,
  Building2,
  Coins,
  DatabaseBackup,
  FolderPlus,
  Save,
  Upload,
} from 'lucide-react-native';
import { exportDatabaseAsJson, getDb } from '../db/database';
import { requestSmsRuntimePermission } from '../services/notifications';

type GlobalMode = 'off' | 'sms' | 'whatsapp' | 'both';
type SimSlot = 'default' | 'sim1' | 'sim2';
type WaProvider = 'intent' | 'cloud_api';

const DEFAULT_TEMPLATE =
  'مرحباً {client_name}، تم قيد مبلغ {amount} {currency} ({type}) مقابل: {note}. رصيدك الحالي: {new_balance} {currency}.';

export default function SettingsScreen() {
  // إعدادات الإشعارات
  const [notifMode, setNotifMode] = useState<GlobalMode>('off');
  const [simSlot, setSimSlot] = useState<SimSlot>('default');
  const [waProvider, setWaProvider] = useState<WaProvider>('intent');
  const [waToken, setWaToken] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);

  // بيانات المتجر لترويسة الـ PDF
  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopAddress, setShopAddress] = useState('');

  // إضافة عملة أو تصنيف جديد
  const [newCurName, setNewCurName] = useState('');
  const [newCurSymbol, setNewCurSymbol] = useState('');
  const [newCatName, setNewCatName] = useState('');

  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const db = await getDb();
      const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
      const map: Record<string, string> = {};
      rows.forEach((r) => (map[r.key] = r.value));

      if (map['notification_mode']) setNotifMode(map['notification_mode'] as GlobalMode);
      if (map['sim_slot']) setSimSlot(map['sim_slot'] as SimSlot);
      if (map['whatsapp_provider']) setWaProvider(map['whatsapp_provider'] as WaProvider);
      if (map['whatsapp_token']) setWaToken(map['whatsapp_token']);
      if (map['whatsapp_phone_id']) setWaPhoneId(map['whatsapp_phone_id']);
      if (map['notification_template']) setTemplate(map['notification_template']);

      if (map['shop_name']) setShopName(map['shop_name']);
      if (map['shop_phone']) setShopPhone(map['shop_phone']);
      if (map['shop_address']) setShopAddress(map['shop_address']);
    } catch (e) {
      console.error('Error loading settings:', e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSettings();
    }, [loadSettings])
  );

  const saveSettingPair = async (key: string, value: string) => {
    const db = await getDb();
    await db.runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value]
    );
  };

  const handleSaveAllSettings = async () => {
    setSaving(true);
    try {
      if (notifMode === 'sms' || notifMode === 'both') {
        await requestSmsRuntimePermission();
      }

      await saveSettingPair('notification_mode', notifMode);
      await saveSettingPair('sim_slot', simSlot);
      await saveSettingPair('whatsapp_provider', waProvider);
      await saveSettingPair('whatsapp_token', waToken.trim());
      await saveSettingPair('whatsapp_phone_id', waPhoneId.trim());
      await saveSettingPair('notification_template', template.trim() || DEFAULT_TEMPLATE);

      await saveSettingPair('shop_name', shopName.trim());
      await saveSettingPair('shop_phone', shopPhone.trim());
      await saveSettingPair('shop_address', shopAddress.trim());

      Alert.alert('تم الحفظ', 'تم حفظ جميع إعدادات الإشعارات وبيانات المتجر بنجاح.');
    } catch (e) {
      Alert.alert('خطأ', 'تعذر حفظ الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  // إضافة عملة جديدة
  const handleAddCurrency = async () => {
    if (!newCurName.trim() || !newCurSymbol.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال اسم العملة ورمزها.');
      return;
    }
    const db = await getDb();
    const id = 'cur_' + Date.now();
    await db.runAsync(
      'INSERT INTO currencies (id, code, name, symbol, decimals, is_default) VALUES (?, ?, ?, ?, 0, 0)',
      [id, newCurSymbol.trim(), newCurName.trim(), newCurSymbol.trim()]
    );
    setNewCurName('');
    setNewCurSymbol('');
    Alert.alert('تم', 'تمت إضافة العملة الجديدة بنجاح.');
  };

  // إضافة تصنيف جديد
  const handleAddCategory = async () => {
    if (!newCatName.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال اسم التصنيف.');
      return;
    }
    const db = await getDb();
    const id = 'cat_' + Date.now();
    await db.runAsync('INSERT INTO categories (id, name, description) VALUES (?, ?, ?)', [
      id,
      newCatName.trim(),
      '',
    ]);
    setNewCatName('');
    Alert.alert('تم', 'تمت إضافة التصنيف الجديد بنجاح.');
  };

  // تصدير نسخة احتياطية
  const handleExportBackup = async () => {
    try {
      const jsonStr = await exportDatabaseAsJson();
      const fileName = `daftar_alhisabat_backup_${new Date().toISOString().split('T')[0]}.json`;
      const fileUri = FileSystem.documentDirectory + fileName;
      await FileSystem.writeAsStringAsync(fileUri, jsonStr, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      await Sharing.shareAsync(fileUri, {
        mimeType: 'application/json',
        dialogTitle: 'حفظ أو مشاركة النسخة الاحتياطية',
      });
    } catch (e) {
      Alert.alert('خطأ', 'تعذر إنشاء النسخة الاحتياطية.');
    }
  };

  // استعادة نسخة احتياطية
  const handleImportBackup = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/json' });
      if (res.canceled || !res.assets || res.assets.length === 0) return;

      const content = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const parsed = JSON.parse(content);

      if (parsed.app !== 'daftar-alhisabat') {
        Alert.alert('ملف غير صالح', 'هذا الملف لا يتبع تطبيق دفتر الحسابات.');
        return;
      }

      Alert.alert(
        'تأكيد الاستعادة',
        'سيتم دمج واستعادة البيانات من النسخة الاحتياطية، هل تريد المتابعة؟',
        [
          { text: 'إلغاء', style: 'cancel' },
          {
            text: 'استعادة الآن',
            onPress: async () => {
              const db = await getDb();
              for (const c of parsed.currencies || []) {
                await db.runAsync(
                  'INSERT OR REPLACE INTO currencies (id, code, name, symbol, decimals, is_default) VALUES (?, ?, ?, ?, ?, ?)',
                  [c.id, c.code, c.name, c.symbol, c.decimals, c.is_default]
                );
              }
              for (const cat of parsed.categories || []) {
                await db.runAsync(
                  'INSERT OR REPLACE INTO categories (id, name, description) VALUES (?, ?, ?)',
                  [cat.id, cat.name, cat.description]
                );
              }
              for (const acc of parsed.accounts || []) {
                await db.runAsync(
                  'INSERT OR REPLACE INTO accounts (id, name, phone, category_id, currency_id, notes, notification_mode, is_settled, settled_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                  [
                    acc.id,
                    acc.name,
                    acc.phone,
                    acc.category_id,
                    acc.currency_id,
                    acc.notes,
                    acc.notification_mode,
                    acc.is_settled,
                    acc.settled_at,
                    acc.created_at,
                  ]
                );
              }
              for (const tx of parsed.transactions || []) {
                await db.runAsync(
                  'INSERT OR REPLACE INTO transactions (id, account_id, currency_id, amount, type, note, date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                  [
                    tx.id,
                    tx.account_id,
                    tx.currency_id,
                    tx.amount,
                    tx.type,
                    tx.note,
                    tx.date,
                    tx.created_at,
                  ]
                );
              }
              Alert.alert('تم بنجاح', 'تمت استعادة جميع البيانات بنجاح!');
            },
          },
        ]
      );
    } catch (e) {
      Alert.alert('خطأ', 'تعذر قراءة ملف النسخة الاحتياطية.');
    }
  };

  const insertTokenToTemplate = (token: string) => {
    setTemplate((prev) => `${prev} ${token}`);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* القسم 1: نظام الإشعارات التلقائية */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Bell color="#0F2942" size={20} />
            <Text style={styles.sectionTitle}>الإشعارات التلقائية (SMS وواتساب)</Text>
          </View>

          <Text style={styles.label}>قناة الإرسال التلقائي عند إضافة حركة جديدة:</Text>
          <View style={styles.optionsGrid}>
            {(
              [
                { id: 'off', label: 'إيقاف الإرسال' },
                { id: 'sms', label: 'رسالة SMS (تلقائي بالخلفية)' },
                { id: 'whatsapp', label: 'واتساب فقط' },
                { id: 'both', label: 'SMS + واتساب معاً' },
              ] as { id: GlobalMode; label: string }[]
            ).map((item) => (
              <TouchableOpacity
                key={item.id}
                onPress={() => setNotifMode(item.id)}
                style={[styles.optionBtn, notifMode === item.id && styles.optionBtnActive]}
