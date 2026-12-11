import * as SQLite from 'expo-sqlite';
import { openLedgerDb } from './schema';

export type TransactionType = 'credit' | 'debit';
export type NotificationMode = 'inherit' | 'off' | 'sms' | 'whatsapp' | 'both';

export interface AccountRow {
  id: string;
  name: string;
  phone: string;
  category_id: string;
  currency_id: string;
  notes: string;
  notification_mode: NotificationMode;
  is_settled: number;
  created_at: string;
}

export interface TransactionRow {
  id: string;
  account_id: string;
  currency_id: string;
  amount: number;
  type: TransactionType;
  note: string;
  date: string;
  created_at: string;
}

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbInstance) {
    dbInstance = await openLedgerDb();
    await seedDefaultsIfEmpty(dbInstance);
  }
  return dbInstance;
}

async function seedDefaultsIfEmpty(db: SQLite.SQLiteDatabase) {
  const existing = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM currencies'
  );
  if ((existing?.count ?? 0) === 0) {
    await db.runAsync(
      'INSERT INTO currencies (id, code, name, symbol, decimals, is_default) VALUES (?, ?, ?, ?, ?, ?)',
      ['cur-yer', 'YER', 'ريال يمني', 'ر.ي', 0, 1]
    );
    await db.runAsync(
      'INSERT INTO currencies (id, code, name, symbol, decimals, is_default) VALUES (?, ?, ?, ?, ?, ?)',
      ['cur-sar', 'SAR', 'ريال سعودي', 'ر.س', 2, 0]
    );
    await db.runAsync(
      'INSERT INTO currencies (id, code, name, symbol, decimals, is_default) VALUES (?, ?, ?, ?, ?, ?)',
      ['cur-usd', 'USD', 'دولار أمريكي', '$', 2, 0]
    );
    await db.runAsync('INSERT INTO categories (id, name, description) VALUES (?, ?, ?)', [
      'cat-clients',
      'عملاء',
      'حسابات العملاء',
    ]);
    await db.runAsync('INSERT INTO categories (id, name, description) VALUES (?, ?, ?)', [
      'cat-suppliers',
      'موردين',
      'حسابات الموردين',
    ]);
    await db.runAsync('INSERT INTO categories (id, name, description) VALUES (?, ?, ?)', [
      'cat-expenses',
      'مصروفات',
      'المصاريف التشغيلية',
    ]);
  }
}

export async function addTransaction(tx: Omit<TransactionRow, 'created_at'>) {
  const db = await getDb();
  const createdAt = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO transactions (id, account_id, currency_id, amount, type, note, date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [tx.id, tx.account_id, tx.currency_id, tx.amount, tx.type, tx.note, tx.date, createdAt]
  );
}

export async function getAccountRunningBalance(accountId: string): Promise<number> {
  const db = await getDb();
  const res = await db.getFirstAsync<{ net: number }>(
    `SELECT COALESCE(SUM(CASE WHEN type = 'credit' THEN amount ELSE -amount END), 0) as net
     FROM transactions WHERE account_id = ?`,
    [accountId]
  );
  return res?.net ?? 0;
}

export async function exportDatabaseAsJson(): Promise<string> {
  const db = await getDb();
  const currencies = await db.getAllAsync('SELECT * FROM currencies');
  const categories = await db.getAllAsync('SELECT * FROM categories');
  const accounts = await db.getAllAsync('SELECT * FROM accounts');
  const transactions = await db.getAllAsync('SELECT * FROM transactions');
  const settings = await db.getAllAsync('SELECT * FROM settings');
  return JSON.stringify(
    {
      app: 'daftar-alhisabat',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      currencies,
      categories,
      accounts,
      transactions,
      settings,
    },
    null,
    2
  );
}
