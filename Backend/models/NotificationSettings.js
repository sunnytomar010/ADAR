import mongoose from 'mongoose';

const notificationSettingsSchema = new mongoose.Schema({
  emailEnabled: { type: Boolean, default: true },
  whatsAppEnabled: { type: Boolean, default: false },
  phoneNumber: { type: String, default: '' },
  telegramEnabled: { type: Boolean, default: false },
  telegramChatId: { type: String, default: '' },
  alertSeverity: { type: String, default: 'Medium - Important events only' },
  backupNotification: { type: String, default: 'Daily backup reports' },
});

export default mongoose.model('NotificationSetting', notificationSettingsSchema);
