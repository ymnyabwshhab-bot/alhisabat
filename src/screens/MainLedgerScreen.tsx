import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Linking,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ArrowUpDown,
  BarChart3,
  DatabaseBackup,
  Eye,
  EyeOff,
  FileText,
  Menu,
  Phone,
  Plus,
  Search,
  Settings,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react-native';
import { RootStackParamList } from '../../App';
import {
  AccountRow,
  addTransaction,
  exportDatabaseAsJson,
  getAccountRunningBalance,
  getDb,
  NotificationMode,
} from '../db/database';
import {
  dispatchBackgroundNotification,
  NotificationSettings,
} from '../services/notifications';

type Props = NativeStackScreenProps<RootStackParamList, 'MainLedger'>;

interface Currency {
  id: string;
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  is_default: number;
}

interface Category {
  id: string;
  name: string;
}

interface AccountWithBalance extends AccountRow {
  balance: number;
  last_date: string | null;
  category_name: string;
}

export default function MainLedgerScreen({ navigation }: Props) {
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [selectedCurrency, setSelectedCurrency] = useState<Currency | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [accounts, setAccounts] = useState<AccountWithBalance[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'balance'>('recent');
  const [hideZero, setHideZero] = useState(false);

  // القائمة الجانبية
  const [drawerVisible, setDrawerVisible] = useState(false);

  // نافذة الإضافة السريعة (عملية / عميل جديد)
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [isNewClient, setIsNewClient] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('+967');
  const [newClientCategory, setNewClientCategory] = useState('cat-clients');
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().split('T')[0]);
  const [saving, setSaving] = useState(false);

  // نافذة التقارير السريعة
  const [reportsModalVisible, setReportsModalVisible] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const db = await getDb();

      const curRows = await db.getAllAsync<Currency>('SELECT * FROM currencies ORDER BY is_default DESC');
      setCurrencies(curRows);

      let activeCur = selectedCurrency;
      if (!activeCur && curRows.length > 0) {
        activeCur = curRows[0];
        setSelectedCurrency(curRows[0]);
      }

      const catRows = await db.getAllAsync<Category>('SELECT id, name FROM categories');
      setCategories(catRows);

      if (activeCur) {
        const accRows = await db.getAllAsync<AccountWithBalance>(
          `SELECT 
            a.*,
            c.name as category_name,
            COALESCE((
              SELECT SUM(CASE WHEN t.type = 'credit' THEN t.amount ELSE -t.amount END)
              FROM transactions t
              WHERE t.account_id = a.id AND t.currency_id = ?
            ), 0) as balance,
            (
              SELECT MAX(t.date)
              FROM transactions t
              WHERE t.account_id = a.id AND t.currency_id = ?
            ) as last_date
          FROM accounts a
          LEFT JOIN categories c ON a.category_id = c.id
          WHERE a.currency_id = ? AND a.is_settled = 0`,
          [activeCur.id, activeCur.id, activeCur.id]
        );
        setAccounts(accRows);
      }
    } catch (err) {
      console.error('Error loading ledger:', err);
    }
  }, [selectedCurrency]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  useEffect(() => {
    loadData();
  }, [selectedCurrency]);

  // تصفية وفرز الحسابات
  const filteredAccounts = accounts
    .filter((acc) => {
      if (selectedCategory !== 'all' && acc.category_id !== selectedCategory) return false;
      if (hideZero && Math.abs(acc.balance) < 0.001) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = acc.name.toLowerCase().includes(q);
        const matchPhone = (acc.phone || '').includes(q);
        return matchName || matchPhone;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'ar');
      if (sortBy === 'balance') return Math.abs(b.balance) - Math.abs(a.balance);
      return (b.last_date || b.created_at).localeCompare(a.last_date || a.created_at);
    });

  // حساب الإجماليات (لك / عليك / الصافي)
  const totalCredit = filteredAccounts
    .filter((a) => a.balance > 0)
    .reduce((sum, a) => sum + a.balance, 0);

  const totalDebit = filteredAccounts
    .filter((a) => a.balance < 0)
    .reduce((sum, a) => sum + Math.abs(a.balance), 0);

  const netBalance = totalCredit - totalDebit;

  const formatNum = (val: number) => {
    const dec = selectedCurrency?.decimals ?? 0;
    return Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
  };

  // جلب إعدادات الإشعارات من قاعدة البيانات
  const getNotificationSettings = async (): Promise<NotificationSettings> => {
    const db = await getDb();
    const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
    const map: Record<string, string> = {};
    rows.forEach((r) => (map[r.key] = r.value));

    return {
      globalMode: (map['notification_mode'] as any) || 'off',
      template:
        map['notification_template'] ||
        'مرحباً {client_name}، تم تسجيل مبلغ {amount} {currency} ({type}) مقابل: {note}. رصيدك الحالي: {new_balance} {currency}.',
      simSlot: (map['sim_slot'] as any) || 'default',
      whatsappProvider: (map['whatsapp_provider'] as any) || 'intent',
      whatsappToken: map['whatsapp_token'] || '',
      whatsappPhoneNumberId: map['whatsapp_phone_id'] || '',
    };
  };

  // حفظ عملية جديدة (له أو عليه) + إرسال الإشعار التلقائي
  const handleSaveTransaction = async (type: 'credit' | 'debit') => {
    if (!selectedCurrency) return;
    const numAmount = parseFloat(amountInput.replace(/,/g, ''));
    if (isNaN(numAmount) || numAmount <= 0) {
      Alert.alert('تنبيه', 'يرجى إدخال مبلغ صحيح أكبر من الصفر.');
      return;
    }

    if (isNewClient && !newClientName.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال اسم العميل الجديد.');
      return;
    }

    if (!isNewClient && !selectedAccountId) {
      Alert.alert('تنبيه', 'يرجى اختيار العميل أو تفعيل خيار "عميل جديد".');
      return;
    }

    setSaving(true);
    try {
      const db = await getDb();
      let targetAccountId = selectedAccountId;
      let clientName = '';
      let clientPhone = '';
      let accNotifMode: NotificationMode = 'inherit';

      if (isNewClient) {
        targetAccountId = 'acc_' + Date.now();
        clientName = newClientName.trim();
        clientPhone = newClientPhone.trim();
        await db.runAsync(
          `INSERT INTO accounts (id, name, phone, category_id, currency_id, notes, notification_mode, is_settled, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'inherit', 0, ?)`,
          [
            targetAccountId,
            clientName,
            clientPhone,
            newClientCategory,
            selectedCurrency.id,
            '',
            new Date().toISOString(),
          ]
        );
      } else {
        const existing = accounts.find((a) => a.id === targetAccountId);
        if (existing) {
          clientName = existing.name;
          clientPhone = existing.phone || '';
          accNotifMode = existing.notification_mode;
        }
      }

      const txId = 'tx_' + Date.now();
      await addTransaction({
        id: txId,
        account_id: targetAccountId,
        currency_id: selectedCurrency.id,
        amount: numAmount,
        type,
        note: noteInput.trim() || (type === 'credit' ? 'له' : 'عليه'),
        date: dateInput,
      });

      // حساب الرصيد الجديد وإرسال الإشعار التلقائي
      const newBal = await getAccountRunningBalance(targetAccountId);
      const settings = await getNotificationSettings();
      const effectiveMode = accNotifMode === 'inherit' ? settings.globalMode : accNotifMode;

      if (effectiveMode !== 'off' && clientPhone) {
        const balText =
          newBal > 0
            ? `${formatNum(newBal)} (له)`
            : newBal < 0
            ? `${formatNum(newBal)} (عليه)`
            : '0 (مصفى)';

        await dispatchBackgroundNotification(clientPhone, effectiveMode, settings, {
          clientName,
          typeLabel: type === 'credit' ? 'له' : 'عليه',
          amount: formatNum(numAmount),
          currencyName: selectedCurrency.symbol,
          note: noteInput.trim() || 'بدون تفاصيل',
          newBalance: balText,
          date: dateInput,
        });
      }

      // تنظيف الحقول وإغلاق النافذة
      setAmountInput('');
      setNoteInput('');
      setNewClientName('');
      setAddModalVisible(false);
      await loadData();
    } catch (e) {
      Alert.alert('خطأ', 'تعذر حفظ العملية، يرجى المحاولة مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  // خيارات الضغط المطول على العميل
  const handleAccountLongPress = (acc: AccountWithBalance) => {
    Alert.alert(acc.name, `الرصيد الحالي: ${formatNum(acc.balance)} ${selectedCurrency?.symbol || ''}`, [
      {
        text: 'اتصال هاتفي',
