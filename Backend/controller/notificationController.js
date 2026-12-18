import twilio from 'twilio';

// Read Twilio credentials from environment variables
const accountSid = process.env.TWILIO_ACCOUNT_SID || process.env.TWILIO_SID || '';
const authToken = process.env.TWILIO_AUTH_TOKEN || process.env.TWILIO_TOKEN || '';
const defaultFrom = process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886';
const contentSid = process.env.TWILIO_CONTENT_SID || ''; // Optional template SID

// Initialize Twilio client
let client = null;
if (accountSid && authToken) {
  try {
    client = twilio(accountSid, authToken);
  } catch (err) {
    console.error('[Twilio] Client init failed:', err.message);
  }
} else {
  console.warn('[Twilio] Credentials not set; WhatsApp sending will fail');
}

export const sendWhatsAppAlert = async (req, res) => {
  try {
    if (!client) throw new Error('Twilio client not configured');

    const { to, from, contentVariables, useTemplate = false, plainText } = req.body;

    if (!to) throw new Error('Missing destination phone number');

    // Dynamic 'from' number, fallback to sandbox
    const whatsappFrom = from ? `whatsapp:${from.replace(/\D/g, '')}` : defaultFrom;
    const whatsappTo = `whatsapp:${to.replace(/\D/g, '')}`;

    // Plain text message (safe for testing)
    if (!useTemplate || !contentSid) {
      const textMessage = plainText || '⚠️ Test alert from Twilio WhatsApp';
      const message = await client.messages.create({
        from: whatsappFrom,
        to: whatsappTo,
        body: textMessage
      });
      return res.status(200).json({ success: true, messageSid: message.sid, type: 'plain_text' });
    }

    // Template message
    let vars = {};
    if (typeof contentVariables === 'string' && contentVariables.trim()) {
      try { vars = JSON.parse(contentVariables); } catch (_) { vars = {}; }
    } else if (contentVariables && typeof contentVariables === 'object') {
      vars = contentVariables;
    }
    if (typeof vars !== 'object' || Array.isArray(vars) || vars === null) vars = {};
    if (!vars['1']) vars['1'] = 'Threat Detected';
    if (!vars['2']) vars['2'] = 'High';

    const message = await client.messages.create({
      from: whatsappFrom,
      to: whatsappTo,
      contentSid: contentSid,
      contentVariables: JSON.stringify(vars)
    });

    res.status(200).json({ success: true, messageSid: message.sid, type: 'template' });

  } catch (error) {
    console.error('[WhatsApp] Error sending message:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
};