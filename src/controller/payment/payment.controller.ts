import { Request, Response } from "express";
import { db } from "../../config/db";
import { ordersTable, productsTable, paymentsTable } from "../../config/schema";
import { and, eq, sql } from "drizzle-orm";

export class PaymentController {

  // WEBHOOK MIDTRANS
  handleWebhook = async (req: Request, res: Response) => {
    try {
      const { order_id, transaction_status, fraud_status } = req.body;

      // 1. Cari data Payment berdasarkan paymentGatewayRef
      const [payment] = await db.select().from(paymentsTable)
        .where(eq(paymentsTable.paymentGatewayRef, order_id)).limit(1);

      if (!payment) return res.status(404).json({ message: "Pembayaran tidak ditemukan" });
      if (payment.status === "Lunas") return res.status(200).json({ message: "Sudah lunas" });

      // 2. Cari data Order
      const [order] = await db.select().from(ordersTable)
        .where(eq(ordersTable.id, payment.orderId)).limit(1);

      if (!order || order.status === "Dibatalkan") {
        return res.status(200).json({ message: "Pesanan sudah dibatalkan" });
      }

      // 3. Logika Update Status Pembayaran
      if (transaction_status === "capture" || transaction_status === "settlement") {
        if (fraud_status === "challenge") return res.status(200).json({ message: "Ditahan sistem" });

        await db.transaction(async (tx) => {
          // Update Payment jadi Lunas
          await tx.update(paymentsTable).set({ status: "Lunas", paidAt: new Date() })
            .where(eq(paymentsTable.id, payment.id));

          // Update Order jadi Diproses (Siap dikirim penjual)
          await tx.update(ordersTable).set({ status: "Diproses" })
            .where(and(eq(ordersTable.id, order.id), eq(ordersTable.status, "Menunggu")));
        });

        return res.status(200).json({ message: "Pembayaran berhasil" });
      }

      // Jika gagal / kedaluwarsa
      if (["cancel", "deny", "expire"].includes(transaction_status)) {
        await db.transaction(async (tx) => {
          await tx.update(paymentsTable).set({ status: "Kedaluwarsa" })
            .where(eq(paymentsTable.id, payment.id));

          const result = await tx.update(ordersTable).set({ status: "Dibatalkan" })
            .where(and(eq(ordersTable.id, order.id), eq(ordersTable.status, "Menunggu")));

          // Kembalikan Stok Barang
          if (result[0].affectedRows > 0) {
            await tx.update(productsTable).set({
              stock: sql`${productsTable.stock} + 1`,
              status: "Tersedia",
            }).where(eq(productsTable.id, order.productId));
          }
        });

        return res.status(200).json({ message: "Pesanan dibatalkan karena pembayaran gagal" });
      }

      return res.status(200).json({ message: "Diterima" });

    } catch (error: any) {
      return res.status(500).json({ message: error.message });
    }
  };
}

export default new PaymentController();