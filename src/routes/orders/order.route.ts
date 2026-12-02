import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorizeRole } from "../../middleware/role.middleware";
import orderController from "../../controller/orders/order.controller";

const router = Router();

router.post("/webhook", orderController.handleWebhook);
router.patch("/auto-complete", orderController.autoCompleteOrders);
router.post("/", authenticate, authorizeRole("Pembeli"), orderController.createOrder);
router.get("/my-orders", authenticate, authorizeRole("Pembeli"), orderController.getMyOrders);
router.get("/seller", authenticate, authorizeRole("Penjual"), orderController.getSellerOrders);
router.get("/:id", authenticate, authorizeRole("Pembeli", "Penjual"), orderController.getOrderById);
router.patch("/:id/cancel", authenticate, authorizeRole("Pembeli"), orderController.cancelOrder);
router.patch("/:id/status", authenticate, authorizeRole("Penjual"), orderController.updateOrderStatus);
router.patch("/:id/complete", authenticate, authorizeRole("Pembeli"), orderController.completeOrder);

export default router;