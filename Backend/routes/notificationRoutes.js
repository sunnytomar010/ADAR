import express from 'express';
import { sendWhatsAppAlert } from '../controller/notificationController.js';
import { authenticate } from '../middlewares/auth.js';

const router = express.Router();

router.post('/send-whatsapp-alert', authenticate, sendWhatsAppAlert);

export default router;
