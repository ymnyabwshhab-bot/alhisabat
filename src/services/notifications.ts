import { Linking, NativeModules, PermissionsAndroid, Platform } from 'react-native';

const { DirectSmsModule } = NativeModules;

export type EffectiveNotificationMode = 'off' | 'sms' | 'whatsapp' | 'both';

export interface NotificationSettings {
  mode: EffectiveNotificationMode;
  template: string;
  simSlot: 'default' | 'sim1' | 'sim2';
  whatsappProvider: 'intent' | 'cloud_api';
  whatsappToken?: string;
  whatsappPhoneNumberId?: string;
}

export interface TemplatePayload {
  clientName: string;
  typeLabel: 'له' | 'عليه';
  amount: string;
  currencyName: string;
  note: string;
  newBalance: string;
  date: string;
}

export function renderArabicTemplate(template: string, payload: TemplatePayload): string {
  return template
    .replaceAll('{client_name}', payload.clientName)
    .replaceAll('{type}', payload.typeLabel)
    .replaceAll('{amount}', payload.amount)
    .replaceAll('{currency}', payload.currencyName)
    .replaceAll('{note}', payload.note || 'بدون تفاصيل')
    .replaceAll('{new_balance}', payload.newBalance)
    .replaceAll('{date}', payload.date);
}

export async function requestSmsRuntimePermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.SEND_SMS, {
    title: 'صلاحية إرسال الرسائل النصية التلقائية',
    message: 'يحتاج تطبيق دفتر الحسابات إلى صلاحية إرسال SMS لإشعار العملاء تلقائياً عند إضافة عملية.',
    buttonPositive: 'سماح',
    buttonNegative: 'رفض',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export async function dispatchBackgroundNotification(
  phone: string,
  mode: EffectiveNotificationMode,
  settings: NotificationSettings,
  payload: TemplatePayload
): Promise<{ smsSent: boolean; whatsappSent: boolean }> {
  if (mode === 'off' || !phone.trim()) {
    return { smsSent: false, whatsappSent: false };
  }

  const message = renderArabicTemplate(settings.template, payload);
  let smsSent = false;
  let whatsappSent = false;

  if (mode === 'sms' || mode === 'both') {
    const granted = await requestSmsRuntimePermission();
    if (granted && DirectSmsModule?.sendSilentSms) {
      smsSent = await DirectSmsModule.sendSilentSms(phone.trim(), message, settings.simSlot);
    }
  }

  if (mode === 'whatsapp' || mode === 'both') {
    const cleanPhone = phone.replace(/[^\d]/g, '');
    if (
      settings.whatsappProvider === 'cloud_api' &&
      settings.whatsappToken &&
      settings.whatsappPhoneNumberId
    ) {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${settings.whatsappPhoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${settings.whatsappToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: cleanPhone,
            type: 'text',
            text: { body: message },
          }),
        }
      );
      whatsappSent = res.ok;
    } else {
      const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
      await Linking.openURL(url);
      whatsappSent = true;
    }
  }

  return { smsSent, whatsappSent };
}
