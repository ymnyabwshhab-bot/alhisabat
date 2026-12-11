import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { RootStackParamList } from '../../App';
import { getDb } from '../db/database';

type Props = NativeStackScreenProps<RootStackParamList, 'MainLedger'>;

interface SummaryRow {
  id: string;
  name: string;
  phone: string;
  categoryName: string;
  netBalance: number;
  lastDate: string;
}

export default function MainLedgerScreen({ navigation }: Props) {
  const [search, setSearch] = useState('');
  const [currencyId, setCurrencyId] = useState('cur-yer');
  const [categoryId, setCategoryId] = useState('all');
  const [sortAsc, setSortAsc] = useState(false);
  const [rows, setRows] = useState<SummaryRow[]>([]);

  const loadRows = useCallback(async () => {
    const db = await getDb();
    const list = await db.getAllAsync<SummaryRow>(
      `SELECT a.id, a.name, COALESCE(a.phone, '') as phone,
              COALESCE(c.name, 'عام') as categoryName,
              COALESCE(SUM(CASE WHEN t.type = 'credit' THEN t.amount ELSE -t.amount END), 0) as netBalance,
              COALESCE(MAX(t.date), substr(a.created_at, 1, 10)) as lastDate
       FROM accounts a
       LEFT JOIN categories c ON c.id = a.category_id
       LEFT JOIN transactions t ON t.account_id = a.id AND t.currency_id = a.currency_id
       WHERE a.currency_id = ?
         AND (? = 'all' OR a.category_id = ?)
       GROUP BY a.id`,
      [currencyId, categoryId, categoryId]
    );
    setRows(list);
  }, [currencyId, categoryId]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', loadRows);
    loadRows();
    return unsub;
  }, [navigation, loadRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = rows.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.phone.includes(q) ||
        String(Math.abs(r.netBalance)).includes(q) ||
        r.lastDate.includes(q)
    );
    return matched.sort((a, b) =>
      sortAsc ? a.netBalance - b.netBalance : b.netBalance - a.netBalance
    );
  }, [rows, search, sortAsc]);

  const totals = useMemo(() => {
    let lah = 0;
    let alayh = 0;
    for (const r of filtered) {
      if (r.netBalance > 0) lah += r.netBalance;
      else if (r.netBalance < 0) alayh += Math.abs(r.netBalance);
    }
    return { lah, alayh, net: lah - alayh };
  }, [filtered]);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TextInput
          style={styles.searchInput}
          placeholder="ابحث بالاسم، المبلغ، التاريخ أو التفاصيل..."
          value={search}
          onChangeText={setSearch}
          textAlign="right"
        />
        <View style={styles.currencyRow}>
          {[
            { id: 'cur-yer', label: 'YER' },
            { id: 'cur-sar', label: 'SAR' },
            { id: 'cur-usd', label: 'USD' },
          ].map((c) => (
            <TouchableOpacity
              key={c.id}
              style={[styles.tabBtn, currencyId === c.id && styles.tabBtnActive]}
              onPress={() => setCurrencyId(c.id)}
            >
              <Text style={[styles.tabText, currencyId === c.id && styles.tabTextActive]}>
                {c.label}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={() => navigation.navigate('Settings')}
          >
            <Text style={styles.settingsText}>الإعدادات</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.tableHeader}>
        <Text style={[styles.th, { flex: 2 }]}>الحساب</Text>
        <TouchableOpacity style={{ flex: 1.2 }} onPress={() => setSortAsc((v) => !v)}>
          <Text style={styles.th}>الرصيد {sortAsc ? '↑' : '↓'}</Text>
        </TouchableOpacity>
        <Text style={[styles.th, { flex: 0.7 }]}>الحالة</Text>
        <Text style={[styles.th, { flex: 1 }]}>آخر حركة</Text>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const isLah = item.netBalance > 0;
          const isAlayh = item.netBalance < 0;
          const statusLabel = isLah ? 'له' : isAlayh ? 'عليه' : 'متزن';
          const statusColor = isLah ? '#16A34A' : isAlayh ? '#DC2626' : '#64748B';

          return (
            <TouchableOpacity
              style={styles.row}
              onPress={() =>
                navigation.navigate('AccountDetail', {
                  accountId: item.id,
                  accountName: item.name,
                })
              }
              onLongPress={() =>
                Alert.alert(item.name, 'خيارات الحساب', [
                  { text: 'إلغاء', style: 'cancel' },
                  {
                    text: 'حذف الحساب',
                    style: 'destructive',
                    onPress: async () => {
                      const db = await getDb();
                      await db.runAsync('DELETE FROM accounts WHERE id = ?', [item.id]);
                      loadRows();
                    },
                  },
                ])
              }
            >
              <View style={{ flex: 2 }}>
                <Text style={styles.accName}>{item.name}</Text>
                <Text style={styles.accSub}>{item.categoryName}</Text>
              </View>
              <Text style={[styles.balance, { flex: 1.2, color: statusColor }]}>
                {Math.abs(item.netBalance).toLocaleString()}
              </Text>
              <Text style={[styles.status, { flex: 0.7, color: statusColor }]}>
                {statusLabel}
              </Text>
              <Text style={[styles.dateText, { flex: 1 }]}>{item.lastDate}</Text>
            </TouchableOpacity>
          );
        }}
      />

      <View style={styles.bottomBar}>
        <View style={styles.summaryCol}>
          <Text style={styles.summaryLabel}>إجمالي له</Text>
          <Text style={[styles.summaryVal, { color: '#16A34A' }]}>
            {totals.lah.toLocaleString()}
          </Text>
        </View>
        <View style={styles.summaryCol}>
          <Text style={styles.summaryLabel}>إجمالي عليه</Text>
          <Text style={[styles.summaryVal, { color: '#DC2626' }]}>
            {totals.alayh.toLocaleString()}
          </Text>
        </View>
        <View style={styles.summaryCol}>
          <Text style={styles.summaryLabel}>الصافي</Text>
          <Text style={styles.summaryVal}>
            {Math.abs(totals.net).toLocaleString()} {totals.net >= 0 ? 'له' : 'عليه'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  topBar: { backgroundColor: '#FFFFFF', padding: 12, borderBottomWidth: 1, borderColor: '#E2E8F0' },
  searchInput: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
  },
  currencyRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  tabBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 6, backgroundColor: '#F1F5F9' },
  tabBtnActive: { backgroundColor: '#0F2942' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  tabTextActive: { color: '#FFFFFF' },
  settingsBtn: { marginStart: 'auto', paddingHorizontal: 12, paddingVertical: 8 },
  settingsText: { color: '#0F2942', fontWeight: '700', fontSize: 13 },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  th: { fontSize: 12, fontWeight: '700', color: '#1E293B', textAlign: 'right' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
  },
  accName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  accSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  balance: { fontSize: 14, fontWeight: '700', textAlign: 'right' },
  status: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  dateText: { fontSize: 12, color: '#475569', textAlign: 'left' },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  summaryCol: { flex: 1, alignItems: 'center' },
  summaryLabel: { fontSize: 11, color: '#64748B' },
  summaryVal: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 2 },
});
