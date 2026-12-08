import { Response, Request } from "express";
import { db } from "../../config/db";
import { ordersTable, productsTable, usersTable, paymentsTable } from "../../config/schema";
import { and, desc, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { AuthRequest } from "../../middleware/auth.middleware";
import { snap } from "../../config/midTrans";

export class OrderController {

  // 1. MEMBUAT PESANAN & MIDTRANS
  createOrder = async (req: AuthRequest, res: Response) => {
    try {
      const buyerId = req.user!.id;
      const { productId, recipientName, phone, shippingAddress, shippingMethod, paymentMethod } = req.body;
      const id = Number(productId);

      if (!Number.isInteger(id) || id <= 0 || !recipientName || !phone || !shippingAddress || !shippingMethod || !paymentMethod) {
        return res.status(400).json({ success: false, message: "Data pesanan belum lengkap" });
      }

      const hiddenShippingCost = 20000;
      let finalTotalPrice = 0;
      let finalShippingCostForDb = 0;

      const result = await db.transaction(async (tx) => {
        // Cek Produk
        const [product] = await tx.select().from(productsTable).where(and(eq(productsTable.id, id), isNull(productsTable.deletedAt))).limit(1);
        if (!product || product.stock <= 0) throw new Error("Produk sudah habis");
        if (product.userId === buyerId) throw new Error("Kamu tidak bisa membeli produk sendiri");

        // Hitung Harga
        const priceInEtalase = Number(product.price);
        if (shippingMethod === "GoSend") {
          finalTotalPrice = priceInEtalase;
          finalShippingCostForDb = hiddenShippingCost;
        } else if (shippingMethod === "Ambil di Toko") {
          finalTotalPrice = priceInEtalase - hiddenShippingCost;
          finalShippingCostForDb = 0;
        } else {
          throw new Error("Metode pengiriman tidak valid");
        }
        if (finalTotalPrice < 0) finalTotalPrice = 0;

        // Kurangi Stok & Ubah Status Produk (Anti Rebutan)
        const stockResult = await tx.update(productsTable).set({
          stock: sql`${productsTable.stock} - 1`,
          status: sql`CASE WHEN ${productsTable.stock} <= 1 THEN 'Habis' ELSE 'Tersedia' END`,
        }).where(and(eq(productsTable.id, id), gt(productsTable.stock, 0), isNull(productsTable.deletedAt)));

        if (stockResult[0].affectedRows === 0) throw new Error("Produk sudah dibeli orang lain");

        // Insert ke tabel ORDERS
        const [insertedOrder] = await tx.insert(ordersTable).values({
          buyerId,
          sellerId: product.userId,
          productId: id,
          recipientName,
          phone,
          shippingAddress,
          shippingMethod,
          shippingCost: finalShippingCostForDb,
          totalPrice: finalTotalPrice.toFixed(2),
          status: paymentMethod === "Digital" ? "Menunggu" : "Diproses", // COD langsung Diproses
        }).$returningId();

        let paymentUrl = null;
        let paymentGatewayRef = null;

        // LOGIKA MIDTRANS
        if (paymentMethod === "Digital") {
          const orderIdForMidtrans = `WEARLOOP-${insertedOrder.id}-${Date.now()}`;
          const parameter = {
            transaction_details: {
              order_id: orderIdForMidtrans,
              gross_amount: Math.round(finalTotalPrice),
            },
          };

          // Tembak API Midtrans
          const transaction = await snap.createTransaction(parameter);
          paymentUrl = transaction.redirect_url;
          paymentGatewayRef = orderIdForMidtrans;
        }

        // Insert ke tabel PAYMENTS (Menyimpan URL Midtrans)
        await tx.insert(paymentsTable).values({
          orderId: insertedOrder.id,
          paymentMethod: paymentMethod,
          amount: finalTotalPrice.toFixed(2),
          status: "Menunggu",
          paymentUrl: paymentUrl,
          paymentGatewayRef: paymentGatewayRef
        });

        return { orderId: insertedOrder.id, paymentUrl };
      });

      return res.status(201).json({
        success: true,
        message: "Pesanan berhasil dibuat",
        data: result,
      });

    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  };


  // 2. PESANAN PEMBELI
  getMyOrders = async (req: AuthRequest, res: Response) => {
    try {
      const buyerId = req.user!.id;

      const orders = await db.select({
          id: ordersTable.id,
          status: ordersTable.status,
          totalPrice: ordersTable.totalPrice,
          shippingMethod: ordersTable.shippingMethod,
          shippingCost: ordersTable.shippingCost,
          shippingAddress: ordersTable.shippingAddress,
          recipientName: ordersTable.recipientName,
          phone: ordersTable.phone,
          createdAt: ordersTable.createdAt,
          deliveredAt: ordersTable.deliveredAt,

          productId: productsTable.id,
          productName: productsTable.name,
          productImage: productsTable.imageUrl,
          productPrice: productsTable.price,
          productNote: productsTable.note,

          sellerName: usersTable.username,
          
          paymentMethod: paymentsTable.paymentMethod,
          paymentStatus: paymentsTable.status,
          paymentUrl: paymentsTable.paymentUrl,

          courierName: ordersTable.courierName,
          courierPhone: ordersTable.courierPhone,
          courierPlate: ordersTable.courierPlate,
        })
        .from(ordersTable)
        .innerJoin(productsTable, eq(ordersTable.productId, productsTable.id))
        .innerJoin(usersTable, eq(productsTable.userId, usersTable.id))
        .leftJoin(paymentsTable, eq(ordersTable.id, paymentsTable.orderId))
        .where(eq(ordersTable.buyerId, buyerId))
        .orderBy(desc(ordersTable.createdAt));

      return res.status(200).json({ success: true, data: orders });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };


  // 3. PESANAN PENJUAL
  getSellerOrders = async (req: AuthRequest, res: Response) => {
    try {
      const sellerId = req.user!.id;

      const orders = await db.select({
          id: ordersTable.id,
          buyerId: ordersTable.buyerId,
          productId: ordersTable.productId,
          recipientName: ordersTable.recipientName,
          phone: ordersTable.phone,
          shippingAddress: ordersTable.shippingAddress,
          shippingMethod: ordersTable.shippingMethod,
          totalPrice: ordersTable.totalPrice,
          status: ordersTable.status,
          createdAt: ordersTable.createdAt,
          
          productName: productsTable.name,
          productImage: productsTable.imageUrl,
          
          paymentMethod: paymentsTable.paymentMethod,
          paymentStatus: paymentsTable.status,

          courierName: ordersTable.courierName,
          courierPhone: ordersTable.courierPhone,
          courierPlate: ordersTable.courierPlate,
        })
        .from(ordersTable)
        .innerJoin(productsTable, eq(ordersTable.productId, productsTable.id))
        .leftJoin(paymentsTable, eq(ordersTable.id, paymentsTable.orderId))
        .where(eq(productsTable.userId, sellerId))
        .orderBy(desc(ordersTable.createdAt));

      return res.status(200).json({ success: true, data: orders });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };


  // 4. DETAIL PESANAN (Pembeli & Penjual)
  getOrderById = async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = req.user!.id;
      const role = req.user!.role;

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "ID pesanan tidak valid" });
      }

      const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, id)).limit(1);
      if (!order) {
        return res.status(404).json({ success: false, message: "Pesanan tidak ditemukan" });
      }

      const [payment] = await db.select().from(paymentsTable).where(eq(paymentsTable.orderId, id)).limit(1);
      const [product] = await db.select().from(productsTable).where(eq(productsTable.id, order.productId)).limit(1);

      // Cek Hak Akses
      if (
        (role === "Pembeli" && order.buyerId !== userId) ||
        (role === "Penjual" && product?.userId !== userId)
      ) {
        return res.status(403).json({ success: false, message: "Kamu tidak memiliki akses ke pesanan ini" });
      }

      return res.status(200).json({
        success: true,
        data: { order, payment, product },
      });

    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };


  // 5. BATALKAN PESANAN OLEH PEMBELI
  cancelOrder = async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const buyerId = req.user!.id;

      await db.transaction(async (tx) => {
        const [order] = await tx.select().from(ordersTable)
          .where(and(eq(ordersTable.id, id), eq(ordersTable.buyerId, buyerId), sql`${ordersTable.status} IN ('Menunggu', 'Diproses')`))
          .limit(1);

        if (!order) throw new Error("Pesanan tidak ditemukan atau tidak bisa dibatalkan");

        const updateResult = await tx.update(ordersTable).set({ status: "Dibatalkan" })
          .where(and(eq(ordersTable.id, id), eq(ordersTable.buyerId, buyerId), sql`${ordersTable.status} IN ('Menunggu', 'Diproses')`));
        
        if (updateResult[0].affectedRows === 0) throw new Error("Pesanan sudah dibatalkan");

        await tx.update(paymentsTable).set({ status: "Kedaluwarsa" }).where(eq(paymentsTable.orderId, id));
        await tx.update(productsTable).set({ stock: sql`${productsTable.stock} + 1`, status: "Tersedia" }).where(eq(productsTable.id, order.productId));
      });

      return res.status(200).json({ success: true, message: "Pesanan berhasil dibatalkan dan stok dikembalikan" });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  };


  // 6. SIMPAN DATA KURIR (GoSend)
  updateCourier = async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const sellerId = req.user!.id;
      const { courierName, courierPhone, courierPlate } = req.body;

      if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "ID pesanan tidak valid" });
      if (!courierName?.trim() || !courierPhone?.trim() || !courierPlate?.trim()) return res.status(400).json({ success: false, message: "Semua data kurir wajib diisi" });

      const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, id)).limit(1);
      if (!order) return res.status(404).json({ success: false, message: "Pesanan tidak ditemukan" });

      const [product] = await db.select().from(productsTable).where(eq(productsTable.id, order.productId)).limit(1);
      if (!product || product.userId !== sellerId) return res.status(403).json({ success: false, message: "Kamu tidak memiliki akses ke pesanan ini" });

      if (order.shippingMethod !== "GoSend") return res.status(400).json({ success: false, message: "Data kurir hanya diperlukan untuk GoSend" });
      if (order.status === "Selesai" || order.status === "Dibatalkan") return res.status(400).json({ success: false, message: "Pesanan sudah selesai atau dibatalkan" });

      await db.update(ordersTable).set({
        courierName: courierName.trim(),
        courierPhone: courierPhone.trim(),
        courierPlate: courierPlate.trim().toUpperCase(),
      }).where(eq(ordersTable.id, id));

      return res.status(200).json({ success: true, message: "Data kurir berhasil disimpan" });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };


  // 7. UPDATE STATUS OLEH PENJUAL (Timer 2x24 Jam Dimulai di Sini)
  updateOrderStatus = async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const sellerId = req.user!.id;
      const { status } = req.body;

      const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, id)).limit(1);
      if (!order) return res.status(404).json({ success: false, message: "Pesanan tidak ditemukan" });
      
      const [product] = await db.select().from(productsTable).where(eq(productsTable.id, order.productId)).limit(1);
      if (!product || product.userId !== sellerId) return res.status(403).json({ success: false, message: "Akses ditolak" });

      await db.transaction(async (tx) => {
        const updateData: any = { status };

        // MULAI HITUNG MUNDUR 2 HARI SAAT STATUS JADI DIKIRIM
        if (status === "Dikirim") {
          updateData.deliveredAt = new Date();
        }

        if (status === "Dibatalkan") {
          await tx.update(paymentsTable).set({ status: "Kedaluwarsa" }).where(eq(paymentsTable.orderId, id));
          await tx.update(productsTable).set({ stock: sql`${productsTable.stock} + 1`, status: "Tersedia" }).where(eq(productsTable.id, order.productId));
        }

        await tx.update(ordersTable).set(updateData).where(eq(ordersTable.id, id));
      });

      return res.status(200).json({ success: true, message: `Status berhasil diubah menjadi ${status}` });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };


  // 8. KONFIRMASI DITERIMA OLEH PEMBELI
  completeOrder = async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const buyerId = req.user!.id;

      const result = await db.update(ordersTable).set({ status: "Selesai" })
        .where(and(eq(ordersTable.id, id), eq(ordersTable.buyerId, buyerId), eq(ordersTable.status, "Dikirim")));

      if (result[0].affectedRows === 0) {
        return res.status(400).json({ success: false, message: "Pesanan tidak ditemukan atau belum dikirim" });
      }

      return res.status(200).json({ success: true, message: "Pesanan berhasil diselesaikan" });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };


  // 9. AUTO SELESAI 2x24 JAM (KHUSUS UNTUK VERCEL CRON)
  autoCompleteOrders = async (req: Request, res: Response) => {
    try {
      // Menghitung waktu 2 hari ke belakang (2 x 24 jam)
      const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

      const result = await db.update(ordersTable).set({ status: "Selesai" })
        .where(and(
          eq(ordersTable.status, "Dikirim"),
          lte(ordersTable.deliveredAt, twoDaysAgo) // Mengecek kolom deliveredAt
        ));

      console.log(`[CRON] Auto-selesai berjalan. ${result[0].affectedRows} pesanan diselesaikan.`);
      
      // WAJIB: Kembalikan response JSON agar Vercel tidak hang
      return res.status(200).json({ 
        success: true, 
        message: `Auto-complete berjalan. ${result[0].affectedRows} pesanan diselesaikan.` 
      });
      
    } catch (error: any) {
      console.error("[CRON] Gagal auto-selesai:", error.message);
      return res.status(500).json({ success: false, message: error.message });
    }
  };
}

export default new OrderController();