import { Router } from "express";
import paymentController from "../../controller/payment/payment.controller";
const router = Router();

// ENDPOINT WEBHOOK MIDTRANS (Tanpa authenticate)
router.post("/webhook", paymentController.handleWebhook);

export default router;