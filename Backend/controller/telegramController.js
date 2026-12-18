// controllers/telegramController.js
import { sendTelegramNotification } from "../utils/telegram.js";

export const sendTestNotification = async (req, res) => {
  try {
    const { message, chat_id } = req.body;
    console.log('Sending Telegram to chat_id:', chat_id);
    await sendTelegramNotification(message || "🚀 Test message from backend!", chat_id);
    res.json({ success: true, message: "Notification sent to Telegram" });
  } catch (error) {
    console.error('Telegram error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};
