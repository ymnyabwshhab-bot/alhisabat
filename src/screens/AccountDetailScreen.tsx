import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { RootStackParamList } from '../../App';
import {
  addTransaction,
  getAccountRunningBalance,
  getDb,
  TransactionRow,
  TransactionType,
} from '../db/database';
import { dispatchBackgroundNotification } from '../services/notifications';

type Props = NativeStackScreenProps<RootStackParamList, 'AccountDetail'>;

export default function AccountDetailScreen({ route }: Props) {
  const { accountId, accountName } = route.params;
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<(TransactionRow & { running: number })[]>([]);
  const [phone, setPhone] = useState('');
  const [currencyId, setCurrencyId] = useState('cur-yer');

  const loadTransactions = useCallback(async () => {
    const db = await getDb();
    const acc = await db.getFirstAsync<{ phone: string; currency_id: string }>(
      'SELECT phone, currency_id FROM accounts WHERE id = ?',
      [accountId]
    );
    if (acc) {
      setPhone(acc.phone || '');
      setCurrencyId(acc.currency_id);
    }
    const list = await db.getAllAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE account_id = ? ORDER BY date ASC, created_at ASC',
      [accountId]
    );
    let running = 0;
    setRows(
      list.map((t) => {
        running += t.type === 'credit' ? t.amount : -t.amount;
        return { ...t, running };
      })
    );
  }, [accountId]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const handleQuickAdd = async (type: TransactionType) => {
    const numeric = parseFloat(amount);
    if (isNaN(numeric) || numeric <= 0) {
      Alert.alert('تنبيه', 'يرجى إدخال مبلغ صحيح');
      return;
    }

    await addTransaction({
      id: `tx-${Date.now()}`,
      account_id: accountId,
      currency_id: currencyId,
      amount: numeric,
      type,
      note: note.trim(),
      date,
    });

    const newBalance = await getAccountRunningBalance(accountId);
    await dispatchBackgroundNotification(
      phone,
      'both',
      {
        mode: 'both',
        template:
          'الأخ {client_name} المحترم، تم قيد مبلغ {amount} {currency} ({type}) عن: {note} بتاريخ {date}. الرصيد: {new_balance}.',
        simSlot: 'default',
        whatsappProvider: 'intent',
      },
      {
        clientName: accountName,
        typeLabel: type === 'credit' ? 'له' : 'عليه',
        amount: numeric.toLocaleString(),
        currencyName: currencyId === 'cur-sar' ? 'ريال سعودي' : currencyId === 'cur-usd' ? 'دولار' : 'ريال يمني',
        note: note.trim(),
        newBalance: `${Math.abs(newBalance).toLocaleString()} (${newBalance >= 0 ? 'له' : 'عليه'})`,
        date,
      }
    );

    setAmount('');
    setNote('');
    loadTransactions();
  };

  const handleExportPdf = async () => {
    const html = `
      <html dir="rtl" lang="ar">
        <body style="font-family: sans-serif; padding: 24px;">
          <h2>كشف حساب: ${accountName}</h2>
          <table border="1" cellspacing="0" cellpadding="8" style="width: 100%; border-collapse: collapse;">
            <tr><th>التاريخ</th><th>المبلغ</th><th>النوع</th><th>التفاصيل</th><th>الرصيد</th></tr>
            ${rows
              .map(
                (r) =>
                  `<tr><td>${r.date}</td><td>${r.amount}</td><td>${r.type === 'credit' ? 'له' : 'عليه'}</td><td>${r.note}</td><td>${Math.abs(r.running)} ${r.running >= 0 ? 'له' : 'عليه'}</td></tr>`
              )
              .join('')}
          </table>
        </body>
      </html>
    `;
    const { uri } = await Print.printToFileAsync({ html });
    await Sharing.shareAsync(uri);
  };

  return (
    <View style={styles.container}>
      <View style={styles.quickBox}>
        <TextInput
          style={styles.input}
          placeholder="المبلغ"
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
          textAlign="right"
        />
        <TextInput
          style={styles.input}
          placeholder="التفاصيل / البيان"
          value={note}
          onChangeText={setNote}
          textAlign="right"
        />
        <TextInput
          style={styles.input}
          placeholder="التاريخ YYYY-MM-DD"
          value={date}
          onChangeText={setDate}
          textAlign="right"
        />
        <View style={styles.btnRow}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#16A34A' }]}
            onPress={() => handleQuickAdd('credit')}
          >
            <Text style={styles.actionText}>+ له</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#DC2626' }]}
            onPress={() => handleQuickAdd('debit')}
          >
            <Text style={styles.actionText}>- عليه</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.pdfBtn} onPress={handleExportPdf}>
          <Text style={styles.pdfText}>تصدير كشف الحساب PDF</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            onLongPress={() =>
              Alert.alert('العملية', item.note || 'تفاصيل العملية', [
                { text: 'إلغاء', style: 'cancel' },
                {
                  text: 'حذف',
                  style: 'destructive',
                  onPress: async () => {
                    const db = await getDb();
                    await db.runAsync('DELETE FROM transactions WHERE id = ?', [item.id]);
                    loadTransactions();
                  },
                },
              ])
            }
          >
            <Text style={[styles.cell, { flex: 1 }]}>{item.date}</Text>
            <Text
              style={[
                styles.cell,
                { flex: 1, color: item.type === 'credit' ? '#16A34A' : '#DC2626', fontWeight: '700' },
              ]}
            >
              {item.amount.toLocaleString()} {item.type === 'credit' ? 'له' : 'عليه'}
            </Text>
            <Text style={[styles.cell, { flex: 1.4 }]}>{item.note || '—'}</Text>
            <Text style={[styles.cell, { flex: 1, fontWeight: '700' }]}>
              {Math.abs(item.running).toLocaleString()} {item.running >= 0 ? 'له' : 'عليه'}
            </Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  quickBox: { backgroundColor: '#FFFFFF', padding: 12, borderBottomWidth: 1, borderColor: '#E2E8F0', gap: 8 },
  input: { backgroundColor: '#F1F5F9', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  btnRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  actionText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  pdfBtn: { alignItems: 'center', paddingVertical: 8 },
  pdfText: { color: '#0F2942', fontWeight: '700', fontSize: 13 },
  row: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
  },
  cell: { fontSize: 12, color: '#0F172A', textAlign: 'right' },
});
