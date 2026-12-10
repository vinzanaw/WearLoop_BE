
import { Request, Response } from "express";
import { createHash, timingSafeEqual } from "crypto";
import { db } from "../../config/db";
import {
  ordersTable,
  productsTable,
  paymentsTable,
} from "../../config/schema";
import { and, eq, sql } from "drizzle-orm";

export class PaymentController {
  private getPaymentType(body: any): string {
    const paymentType = body.payment_type?.toLowerCase();

    if (paymentType === "bank_transfer") {
      const bank = body.va_numbers?.[0]?.bank || body.bank;

      if (bank) return `${bank.toUpperCase()} Virtual Account`;
      if (body.permata_va_number) return "Permata Virtual Account";

      return "Bank Transfer";
    }

    if (paymentType === "echannel") return "Mandiri Bill";
    if (paymentType === "gopay") return "GoPay";
    if (paymentType === "qris") return "QRIS";
    if (paymentType === "shopeepay") return "ShopeePay";
    if (paymentType === "cstore") return body.store || "Convenience Store";
    if (paymentType === "credit_card") return "Credit Card";
    if (paymentType === "akulaku") return "Akulaku";
    if (paymentType === "dana") return "DANA";

    return paymentType
      ? paymentType.replace(/_/g, " ").replace(/\b\w/g, (char: string) => char.toUpperCase())
      : "Digital";
  }

  private verifySignature(body: any): boolean {
    const signatureSecretKey =
      process.env.MIDTRANS_SIGNATURE_SECRET_KEY?.trim();

    if (
      !signatureSecretKey ||
      !body?.order_id ||
      body?.status_code == null ||
      body?.gross_amount == null ||
      !body?.signature_key
    ) {
      console.log("❌ Data verifikasi signature tidak lengkap");
      return false;
    }

    const rawString =
      String(body.order_id) +
      String(body.status_code) +
      String(body.gross_amount) +
      signatureSecretKey;

    const expectedSignature = createHash("sha512")
      .update(rawString)
      .digest();

    const receivedSignature = String(body.signature_key);

    if (!/^[a-fA-F0-9]{128}$/.test(receivedSignature)) {
      console.log("❌ Format signature tidak valid");
      return false;
    }

    const receivedBuffer = Buffer.from(receivedSignature, "hex");

    const isValid = timingSafeEqual(
      expectedSignature,
      receivedBuffer
    );

    console.log(
      isValid
        ? "✅ SIGNATURE MIDTRANS VALID"
        : "❌ SIGNATURE MIDTRANS TIDAK VALID"
    );

    return isValid;
  }

  handleWebhook = async (req: Request, res: Response) => {
    try {
      const body = req.body;

      console.log("=== 🚀 WEBHOOK MIDTRANS MASUK ===");
      console.log("Order ID:", body?.order_id);
      console.log("Status Transaksi:", body?.transaction_status);

      if (!body || !body.order_id) {
        return res.status(400).json({
          success: false,
          message: "Bad Request: Body atau order_id tidak ditemukan",
        });
      }

      const {
        order_id,
        transaction_status,
        fraud_status,
      } = body;

      if (!this.verifySignature(body)) {
        return res.status(401).json({
          success: false,
          message: "Signature Midtrans tidak valid",
        });
      }

      console.log("✅ Signature Valid!");

      const [payment] = await db
        .select()
        .from(paymentsTable)
        .where(eq(paymentsTable.paymentGatewayRef, order_id))
        .limit(1);

      if (!payment) {
        console.log(`❌ Payment dengan ref ${order_id} tidak ditemukan`);

        return res.status(404).json({
          success: false,
          message: "Pembayaran tidak ditemukan",
        });
      }

      const [order] = await db
        .select()
        .from(ordersTable)
        .where(eq(ordersTable.id, payment.orderId))
        .limit(1);

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Pesanan tidak ditemukan",
        });
      }

      if (order.status === "Dibatalkan") {
        return res.status(200).json({
          success: true,
          message: "Pesanan sudah dibatalkan",
        });
      }

      if (payment.status === "Lunas") {
        return res.status(200).json({
          success: true,
          message: "Pembayaran sudah lunas",
        });
      }

      const notificationAmount = Number(body.gross_amount);
      const savedAmount = Number(payment.amount);

      if (
        !Number.isFinite(notificationAmount) ||
        !Number.isFinite(savedAmount) ||
        Math.round(notificationAmount) !== Math.round(savedAmount)
      ) {
        console.log(
          `❌ Nominal tidak sesuai. Notif: ${notificationAmount}, DB: ${savedAmount}`
        );

        return res.status(400).json({
          success: false,
          message: "Nominal pembayaran tidak sesuai",
        });
      }

      const paymentType = this.getPaymentType(body);

      await db
        .update(paymentsTable)
        .set({ paymentType })
        .where(eq(paymentsTable.id, payment.id));

      const isSuccess =
        transaction_status === "settlement" ||
        transaction_status === "capture";

      if (isSuccess) {
        if (fraud_status && fraud_status !== "accept") {
          return res.status(200).json({
            success: true,
            message: "Pembayaran masih dalam pemeriksaan",
          });
        }

        await db.transaction(async (tx) => {
          await tx
            .update(paymentsTable)
            .set({
              status: "Lunas",
              paymentType,
              paidAt: new Date(),
            })
            .where(eq(paymentsTable.id, payment.id));

          await tx
            .update(ordersTable)
            .set({
              status: "Diproses",
            })
            .where(
              and(
                eq(ordersTable.id, order.id),
                eq(ordersTable.status, "Menunggu")
              )
            );
        });

        console.log("✅ SUKSES! Database berhasil diupdate: Lunas & Diproses");

        return res.status(200).json({
          success: true,
          message: "Pembayaran berhasil",
          paymentType,
        });
      }

      if (["cancel", "deny", "expire"].includes(transaction_status)) {
        await db.transaction(async (tx) => {
          const paymentStatus =
            transaction_status === "expire"
              ? "Kedaluwarsa"
              : "Gagal";

          await tx
            .update(paymentsTable)
            .set({
              status: paymentStatus,
              paymentType,
            })
            .where(eq(paymentsTable.id, payment.id));

          const result = await tx
            .update(ordersTable)
            .set({
              status: "Dibatalkan",
            })
            .where(
              and(
                eq(ordersTable.id, order.id),
                eq(ordersTable.status, "Menunggu")
              )
            );

          if (result[0].affectedRows > 0) {
            await tx
              .update(productsTable)
              .set({
                stock: sql`${productsTable.stock} + 1`,
                status: "Tersedia",
              })
              .where(eq(productsTable.id, order.productId));
          }
        });

        return res.status(200).json({
          success: true,
          message: "Pembayaran gagal atau kedaluwarsa",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Notifikasi diterima",
        status: transaction_status,
      });

    } catch (error: any) {
      console.error("❌ WEBHOOK MIDTRANS ERROR:", error);

      return res.status(500).json({
        success: false,
        message: error.message || "Internal Server Error",
      });
    }
  };
}

export default new PaymentController();