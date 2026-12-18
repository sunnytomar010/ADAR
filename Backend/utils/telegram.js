// utils/telegram.js
import axios from "axios";
import dotenv from "dotenv";
dotenv.config();

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

export const sendTelegramNotification = async (message, chatId = null) => {
  const url = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`;
  const chat_id = chatId || CHAT_ID;

  if (!chat_id) {
    throw new Error("Chat ID not provided");
  }

  try {
    await axios.post(url, { chat_id, text: message });
    console.log("✅ Telegram notification sent!");
  } catch (error) {
    console.error("❌ Telegram error:", error.response?.data || error);
    throw new Error(error.response?.data?.description || "Failed to send Telegram message");
  }
};
