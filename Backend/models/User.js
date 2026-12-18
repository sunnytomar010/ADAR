import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  firstname: { type: String, default: '' },
  lastname: { type: String, default: '' },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, default: 'user' },
  // Notification preferences
  telegramEnabled: { type: Boolean, default: false },
  telegramChatId: { type: String, default: null },
  emailEnabled: { type: Boolean, default: true },
});

export default mongoose.model('User', userSchema);
