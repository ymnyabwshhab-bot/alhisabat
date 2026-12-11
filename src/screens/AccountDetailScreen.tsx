import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Linking,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  Edit3,
  FileText,
  Phone,
  Search,
  Send,
  X,
} from 'lucide-react-native';
import { RootStackParamList } from '../../App';
import {
  AccountRow,
  addTransaction,
  getAccountRunningBalance,
  getDb,
  NotificationMode,
  TransactionRow,
} from '../db/database';
import {
  dispatchBackgroundNotification,
  NotificationSettings,
} from '../services/notifications';

const h = React.createElement;

type Props = NativeStackScreenProps<RootStackParamList, 'AccountDetail'>;

interface TxWithRunning extends TransactionRow {
  running_balance: number;
}

export default function AccountDetailScreen({ route, navigation }: Props) {
  const { accountId } = route.params;

  const [account, setAccount] = useState<AccountRow | null>(null);
  const [currencySymbol, setCurrencySymbol] = useState('');
  const [currencyName, setCurrencyName] = useState('');
  const [decimals, setDecimals] = useState(0);
  const [transactions, setTransactions] = useState<TxWithRunning[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  const [txModalVisible, setTxModalVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRow | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().split('T')[0]);
  const [saving, setSaving] = useState(false);

  const [editClientVisible, setEditClientVisible] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientNotifMode, setClientNotifMode] = useState<NotificationMode>('inherit');

  const loadAccountDetails = useCallback(async () => {
    try {
      const db = await getDb();
      const acc = await db.getFirstAsync<AccountRow>('SELECT * FROM accounts WHERE id = ?', [
        accountId,
      ]);
      if (!acc) return;
      setAccount(acc);
      setClientName(acc.name);
      setClientPhone(acc.phone || '');
      setClientNotifMode(acc.notification_mode);
      navigation.setOptions({ title: acc.name });

      const cur = await db.getFirstAsync<{ symbol: string; name: string; decimals: number }>(
        'SELECT symbol, name, decimals FROM currencies WHERE id = ?',
        [acc.currency_id]
      );
      if (cur) {
        setCurrencySymbol(cur.symbol);
        setCurrencyName(cur.name);
        setDecimals(cur.decimals);
      }

      const txRows = await db.getAllAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE account_id = ? ORDER BY date ASC, created_at ASC',
        [accountId]
      );

      let running = 0;
      const computed: TxWithRunning[] = txRows.map((tx) => {
        running += tx.type === 'credit' ? tx.amount : -tx.amount;
        return { ...tx, running_balance: running };
      });

      setTransactions(computed.reverse());
    } catch (err) {
      console.error(err);
    }
  }, [accountId, navigation]);

  useFocusEffect(
    useCallback(() => {
      loadAccountDetails();
    }, [loadAccountDetails])
  );

  const formatNum = (val: number) =>
    Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });

  const filteredTransactions = transactions.filter((t) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (t.note || '').toLowerCase().includes(q) || t.date.includes(q);
  });

  const totalCredit = transactions
    .filter((t) => t.type === 'credit')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalDebit = transactions
    .filter((t) => t.type === 'debit')
    .reduce((sum, t) => sum + t.amount, 0);

  const netBalance = totalCredit - totalDebit;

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

  const handleSaveTx = async (type: 'credit' | 'debit') => {
    if (!account) return;
    const num = parseFloat(amountInput.replace(/,/g, ''));
    if (isNaN(num) || num <= 0) {
      Alert.alert('تنبيه', 'يرجى إدخال مبلغ صحيح.');
      return;
    }

    setSaving(true);
    try {
      const db = await getDb();
      if (editingTx) {
        await db.runAsync(
          'UPDATE transactions SET amount = ?, type = ?, note = ?, date = ? WHERE id = ?',
          [num, type, noteInput.trim() || (type === 'credit' ? 'له' : 'عليه'), dateInput, editingTx.id]
        );
      } else {
        await addTransaction({
          id: 'tx_' + Date.now(),
          account_id: account.id,
          currency_id: account.currency_id,
          amount: num,
          type,
          note: noteInput.trim() || (type === 'credit' ? 'له' : 'عليه'),
          date: dateInput,
        });
      }

      const newBal = await getAccountRunningBalance(account.id);
      const settings = await getNotificationSettings();
      const effectiveMode =
        account.notification_mode === 'inherit' ? settings.globalMode : account.notification_mode;

      if (effectiveMode !== 'off' && account.phone) {
        const balText =
          newBal > 0
            ? `${formatNum(newBal)} (له)`
            : newBal < 0
            ? `${formatNum(newBal)} (عليه)`
            : '0 (مصفى)';

        await dispatchBackgroundNotification(account.phone, effectiveMode, settings, {
          clientName: account.name,
          typeLabel: type === 'credit' ? 'له' : 'عليه',
          amount: formatNum(num),
          currencyName: currencySymbol,
          note: noteInput.trim() || 'بدون تفاصيل',
          newBalance: balText,
          date: dateInput,
        });
      }

      setEditingTx(null);
      setAmountInput('');
      setNoteInput('');
      setTxModalVisible(false);
      await loadAccountDetails();
    } catch (e) {
      Alert.alert('خطأ', 'تعذر حفظ العملية.');
    } finally {
      setSaving(false);
    }
  };

  const handleTxLongPress = (tx: TxWithRunning) => {
    Alert.alert('خيارات العملية', `${tx.note} (${formatNum(tx.amount)} ${currencySymbol})`, [
      {
        text: 'تعديل العملية',
        onPress: () => {
          setEditingTx(tx);
          setAmountInput(String(tx.amount));
          setNoteInput(tx.note || '');
          setDateInput(tx.date);
          setTxModalVisible(true);
        },
      },
      {
        text: 'حذف العملية',
        style: 'destructive',
        onPress: async () => {
          const db = await getDb();
          await db.runAsync('DELETE FROM transactions WHERE id = ?', [tx.id]);
          loadAccountDetails();
        },
      },
      { text: 'إلغاء', style: 'cancel' },
    ]);
  };

  const handleUpdateClient = async () => {
    if (!account || !clientName.trim()) return;
    const db = await getDb();
    await db.runAsync(
      'UPDATE accounts SET name = ?, phone = ?, notification_mode = ? WHERE id = ?',
      [clientName.trim(), clientPhone.trim(), clientNotifMode, account.id]
    );
    setEditClientVisible(false);
    loadAccountDetails();
  };

  const handleExportPdf = async () => {
    if (!account) return;
    try {
      const db = await getDb();
      const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
      const map: Record<string, string> = {};
      rows.forEach((r) => (map[r.key] = r.value));

      const shopName = map['shop_name'] || 'دفتر الحسابات';
      const shopPhone = map['shop_phone'] || '';
      const shopAddress = map['shop_address'] || '';

      const orderedTx = [...transactions].reverse();
      const tableRows = orderedTx
        .map(
          (t) =>
            '<tr>' +
            `<td>${t.date}</td>` +
            `<td>${t.note || '-'}</td>` +
            `<td style="color:#15803D;font-weight:bold;">${t.type === 'credit' ? formatNum(t.amount) : '-'}</td>` +
            `<td style="color:#B91C1C;font-weight:bold;">${t.type === 'debit' ? formatNum(t.amount) : '-'}</td>` +
            `<td style="font-weight:bold;">${formatNum(t.running_balance)} ${t.running_balance >= 0 ? 'له' : 'عليه'}</td>` +
            '</tr>'
        )
        .join('');

      const html =
        '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8" />' +
        '<style>' +
        'body{font-family:Arial,sans-serif;padding:20px;color:#0F172A}' +
        '.header{background:#0F2942;color:#fff;padding:16px;border-radius:8px;text-align:center;margin-bottom:18px}' +
        '.header h1{margin:0 0 6px 0;font-size:22px}.header p{margin:2px 0;font-size:13px;color:#CBD5E1}' +
        '.client-box{background:#F1F5F9;padding:12px;border-radius:8px;margin-bottom:16px}' +
        'table{width:100%;border-collapse:collapse;margin-bottom:18px}' +
        'th,td{border:1px solid #CBD5E1;padding:8px;text-align:center;font-size:13px}' +
