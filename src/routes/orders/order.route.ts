import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorizeRole } from "../../middleware/role.middleware";
import orderController from "../../controller/orders/order.controller";

const router = Router();

router.get(
  "/auto-complete",
  orderController.autoCompleteOrders
);

// ENDPOINT KHUSUS PEMBELI
router.post(
  "/",
  authenticate,
  authorizeRole("Pembeli"),
  orderController.createOrder
);

router.get(
  "/my-orders",
  authenticate,
  authorizeRole("Pembeli"),
  orderController.getMyOrders
);

router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRole("Pembeli"),
  orderController.cancelOrder
);

router.patch(
  "/:id/complete",
  authenticate,
  authorizeRole("Pembeli"),
  orderController.completeOrder
);

// ENDPOINT KHUSUS PENJUAL
router.get(
  "/seller",
  authenticate,
  authorizeRole("Penjual"),
  orderController.getSellerOrders
);

// SIMPAN DATA KURIR
router.patch(
  "/:id/courier",
  authenticate,
  authorizeRole("Penjual"),
  orderController.updateCourier
);

// UPDATE STATUS PESANAN
router.patch(
  "/:id/status",
  authenticate,
  authorizeRole("Penjual"),
  orderController.updateOrderStatus
);

// DETAIL PESANAN PEMBELI DAN PENJUAL
router.get(
  "/:id",
  authenticate,
  authorizeRole("Pembeli", "Penjual"),
  orderController.getOrderById
);

export default router;