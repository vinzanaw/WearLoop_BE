import { Request, Response } from "express";
import { createHash, timingSafeEqual } from "crypto";
import { db } from "../../config/db";
import { ordersTable, productsTable, paymentsTable } from "../../config/schema";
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
    const serverKey = process.env.MIDTRANS_SERVER_KEY;

    if (
      !serverKey ||
      !body ||
      !body.order_id ||
      !body.status_code ||
      !body.gross_amount ||
      !body.signature_key
    ) {
      console.log("❌ VERIFIKASI GAGAL: Ada data yang kosong (Server Key / Body / Signature)");
      return false;
    }

    const receivedSignature = String(body.signature_key);
    if (!/^[a-fA-F0-9]{128}$/.test(receivedSignature)) return false;
    const receivedBuffer = Buffer.from(receivedSignature, "hex");

    // =====================================================================
    // SKENARIO 1: Format asli dari Midtrans (biasanya ada .00 di akhir)
    // =====================================================================
    const rawString1 = body.order_id + body.status_code + body.gross_amount + serverKey;
    let signature1 = createHash("sha512").update(rawString1).digest("hex");
    
    console.log("Mencoba format 1 (dengan .00):", signature1 === receivedSignature ? "✅ COCOK" : "❌ BEDA");
    if (signature1 === receivedSignature) return true;

    // =====================================================================
    // SKENARIO 2: Mengantisipasi bug Midtrans yang menghilangkan .00 saat hash
    // =====================================================================
    const grossAmountString = String(body.gross_amount);
    if (grossAmountString.endsWith(".00")) {
      const rawString2 = body.order_id + body.status_code + grossAmountString.replace(".00", "") + serverKey;
      let signature2 = createHash("sha512").update(rawString2).digest("hex");
      
      console.log("Mencoba format 2 (tanpa .00):", signature2 === receivedSignature ? "✅ COCOK" : "❌ BEDA");
      if (signature2 === receivedSignature) return true;
    }

    // =====================================================================
    // SKENARIO 3: Mengubah format string ke float murni
    // =====================================================================
    const rawString3 = body.order_id + body.status_code + parseFloat(grossAmountString).toString() + serverKey;
    let signature3 = createHash("sha512").update(rawString3).digest("hex");
    
    console.log("Mencoba format 3 (parseFloat):", signature3 === receivedSignature ? "✅ COCOK" : "❌ BEDA");
    if (signature3 === receivedSignature) return true;

    console.log("❌ SEMUA SKENARIO GAGAL. PASTIKAN SERVER KEY DI VERCEL SAMA DENGAN DI MIDTRANS.");
    return false;
  }

  // WEBHOOK MIDTRANS
  handleWebhook = async (req: Request, res: Response) => {
    try {
      const body = req.body;

      console.log("=== 🚀 WEBHOOK MIDTRANS MASUK ===");
      console.log("Order ID:", body?.order_id);
      console.log("Status Transaksi:", body?.transaction_status);

      // 0. PENGAMAN: Cek jika body kosong (mencegah Error 500)
      if (!body || !body.order_id) {
        return res.status(400).json({
          success: false,
          message: "Bad Request: Body atau order_id tidak ditemukan",
        });
      }

      const { order_id, transaction_status, fraud_status } = body;

      // 1. Verifikasi signature dari Midtrans
      if (!this.verifySignature(body)) {
        return res.status(401).json({
          success: false,
          message: "Signature Midtrans tidak valid",
        });
      }
      console.log("✅ Signature Valid!");

      // 2. Cari pembayaran
      const [payment] = await db.select()
        .from(paymentsTable)
        .where(eq(paymentsTable.paymentGatewayRef, order_id))
        .limit(1);

      if (!payment) {
        console.log(`❌ Payment dengan ref ${order_id} TIDAK DITEMUKAN di database.`);
        return res.status(404).json({
          success: false,
          message: "Pembayaran tidak ditemukan",
        });
      }

      // 3. Cari pesanan
      const [order] = await db.select()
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

      // 4. Jangan mengubah pembayaran yang sudah lunas
      if (payment.status === "Lunas") {
        return res.status(200).json({
          success: true,
          message: "Pembayaran sudah lunas",
        });
      }

      // 5. Ambil nama metode pembayaran
      const paymentType = this.getPaymentType(body);

      // 6. Pastikan nominal notifikasi sesuai nominal pesanan
      const notificationAmount = Number(body.gross_amount);
      const savedAmount = Number(payment.amount);

      if (
        !Number.isFinite(notificationAmount) ||
        Math.round(notificationAmount) !== Math.round(savedAmount)
      ) {
        console.log(`❌ Nominal tidak sesuai. Notif: ${notificationAmount}, DB: ${savedAmount}`);
        return res.status(400).json({
          success: false,
          message: "Nominal pembayaran tidak sesuai",
        });
      }

      // Simpan metode pembayaran yang dikirim Midtrans
      await db.update(paymentsTable)
        .set({ paymentType })
        .where(eq(paymentsTable.id, payment.id));

      // 7. Pembayaran berhasil
      const isSuccess = transaction_status === "settlement" || transaction_status === "capture";

      if (isSuccess) {
        if (fraud_status && fraud_status !== "accept") {
          return res.status(200).json({
            success: true,
            message: "Pembayaran masih dalam pemeriksaan",
          });
        }

        await db.transaction(async (tx) => {
          await tx.update(paymentsTable)
            .set({
              status: "Lunas",
              paymentType,
              paidAt: new Date(),
            })
            .where(eq(paymentsTable.id, payment.id));

          await tx.update(ordersTable)
            .set({ status: "Diproses" })
            .where(and(
              eq(ordersTable.id, order.id),
              eq(ordersTable.status, "Menunggu")
            ));
        });

        console.log("✅ SUKSES! Database berhasil diupdate: Lunas & Diproses");
        return res.status(200).json({
          success: true,
          message: "Pembayaran berhasil",
          paymentType,
        });
      }

      // 8. Pembayaran gagal atau kedaluwarsa
      if (["cancel", "deny", "expire"].includes(transaction_status)) {
        await db.transaction(async (tx) => {
          const paymentStatus = transaction_status === "expire" ? "Kedaluwarsa" : "Gagal";

          await tx.update(paymentsTable)
            .set({
              status: paymentStatus,
              paymentType,
            })
            .where(eq(paymentsTable.id, payment.id));

          const result = await tx.update(ordersTable)
            .set({ status: "Dibatalkan" })
            .where(and(
              eq(ordersTable.id, order.id),
              eq(ordersTable.status, "Menunggu")
            ));

          if (result[0].affectedRows > 0) {
            await tx.update(productsTable)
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
      });

    } catch (error: any) {
      console.error("❌ WEBHOOK MIDTRANS ERROR:", error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };
}

export default new PaymentController();