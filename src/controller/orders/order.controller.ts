import { Response, Request } from "express";
import { db } from "../../config/db";
import { ordersTable, productsTable } from "../../config/schema";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { AuthRequest } from "../../middleware/auth.middleware";
import { snap } from "../../config/midTrans";

export class OrderController {
  createOrder = async (req: AuthRequest, res: Response) => {
    try {
      const buyerId = req.user!.id;
      const {
        productId,
        recipientName,
        phone,
        shippingAddress,
        shippingMethod,
        paymentMethod,
      } = req.body;

      const id = Number(productId);

      if (
        !Number.isInteger(id) ||
        id <= 0 ||
        !recipientName ||
        !phone ||
        !shippingAddress ||
        !shippingMethod ||
        !paymentMethod
      ) {
        return res.status(400).json({ success: false, message: "Data pesanan belum lengkap" });
      }

      const hiddenShippingCost = 20000;
      let finalTotalPrice = 0;
      let finalShippingCostForDb = 0;

      const result = await db.transaction(async (tx) => {
        const [product] = await tx
          .select()
          .from(productsTable)
          .where(and(eq(productsTable.id, id), isNull(productsTable.deletedAt)))
          .limit(1);

        if (!product || product.stock <= 0) throw new Error("Produk sudah habis");
        if (product.userId === buyerId) throw new Error("Kamu tidak bisa membeli produk sendiri");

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

        const stockResult = await tx
          .update(productsTable)
          .set({
            stock: sql`${productsTable.stock} - 1`,
            status: sql`CASE WHEN ${productsTable.stock} <= 1 THEN 'Habis' ELSE 'Tersedia' END`,
          })
          .where(and(eq(productsTable.id, id), gt(productsTable.stock, 0), isNull(productsTable.deletedAt)));

        if (stockResult[0].affectedRows === 0) throw new Error("Produk sudah dibeli orang lain");

        const [insertedOrder] = await tx.insert(ordersTable).values({
          buyerId,
          productId: id,
          recipientName,
          phone,
          shippingAddress,
          shippingMethod,
          shippingCost: finalShippingCostForDb,
          paymentMethod,
          totalPrice: finalTotalPrice.toFixed(2),
          status: "Diproses",
          paymentStatus: "Menunggu",
        }).$returningId();

        return { orderId: insertedOrder.id, totalPrice: finalTotalPrice };
      });

      if (paymentMethod === "Digital") {
        const parameter = {
          transaction_details: {
            order_id: `WEARLOOP-${result.orderId}-${Date.now()}`,
            gross_amount: Math.round(result.totalPrice),
          },
        };

        const transaction = await snap.createTransaction(parameter);

        await db.update(ordersTable)
          .set({ paymentUrl: transaction.redirect_url, paymentGatewayRef: parameter.transaction_details.order_id })
          .where(eq(ordersTable.id, result.orderId));

        return res.status(201).json({
          success: true,
          message: "Pesanan berhasil dibuat, silakan bayar",
          data: { orderId: result.orderId, paymentUrl: transaction.redirect_url },
        });
      }

      return res.status(201).json({
        success: true,
        message: "Pesanan COD berhasil dibuat",
        data: { orderId: result.orderId },
      });

    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  };

  handleWebhook = async (req: Request, res: Response) => {
    try {
      const { order_id, transaction_status, fraud_status } = req.body;

      const [order] = await db
        .select()
        .from(ordersTable)
        .where(eq(ordersTable.paymentGatewayRef, order_id))
        .limit(1);

      if (!order) return res.status(404).json({ message: "Pesanan tidak ditemukan" });
      
      if (order.paymentStatus === "Lunas") return res.status(200).json({ message: "Sudah lunas" });
      
      // FIX: Cegah webhook memproses pesanan yang sudah dibatalkan pembeli
      if (order.status === "Dibatalkan") {
        return res.status(200).json({ message: "Pesanan sudah dibatalkan" });
      }

      if (transaction_status === "capture" || transaction_status === "settlement") {
        if (fraud_status === "challenge") return res.status(200).json({ message: "Ditahan sistem" });

        await db.transaction(async (tx) => {
          await tx.update(ordersTable)
            .set({ paymentStatus: "Lunas", status: "Diproses" })
            .where(eq(ordersTable.id, order.id));
        });
        return res.status(200).json({ message: "Pembayaran berhasil" });
      }

      if (["cancel", "deny", "expire"].includes(transaction_status)) {
        await db.transaction(async (tx) => {
          await tx.update(ordersTable)
            .set({ paymentStatus: "Kedaluwarsa", status: "Dibatalkan" })
            .where(eq(ordersTable.id, order.id));

          await tx.update(productsTable)
            .set({ stock: sql`${productsTable.stock} + 1`, status: "Tersedia" })
            .where(eq(productsTable.id, order.productId));
        });
        return res.status(200).json({ message: "Pesanan dibatalkan" });
      }

      return res.status(200).json({ message: "Diterima" });
    } catch (error: any) {
      return res.status(500).json({ message: error.message });
    }
  };

  getMyOrders = async (req: AuthRequest, res: Response) => {
    try {
      const buyerId = req.user!.id;

      const orders = await db
        .select()
        .from(ordersTable)
        .where(eq(ordersTable.buyerId, buyerId))
        .orderBy(desc(ordersTable.createdAt));

      return res.status(200).json({
        success: true,
        data: orders,
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };

  getSellerOrders = async (req: AuthRequest, res: Response) => {
    try {
      const sellerId = req.user!.id;

      const orders = await db
        .select({
          id: ordersTable.id,
          buyerId: ordersTable.buyerId,
          productId: ordersTable.productId,
          recipientName: ordersTable.recipientName,
          phone: ordersTable.phone,
          shippingAddress: ordersTable.shippingAddress,
          shippingMethod: ordersTable.shippingMethod,
          shippingCost: ordersTable.shippingCost,
          paymentMethod: ordersTable.paymentMethod,
          paymentStatus: ordersTable.paymentStatus,
          totalPrice: ordersTable.totalPrice,
          status: ordersTable.status,
          createdAt: ordersTable.createdAt,
          productName: productsTable.name,
          productImage: productsTable.imageUrl,
        })
        .from(ordersTable)
        .innerJoin(productsTable, eq(ordersTable.productId, productsTable.id))
        .where(eq(productsTable.userId, sellerId))
        .orderBy(desc(ordersTable.createdAt));

      return res.status(200).json({
        success: true,
        data: orders,
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  };

  getOrderById = async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = req.user!.id;
      const role = req.user!.role;

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "ID pesanan tidak valid" });
      }

      const [order] = await db
        .select()
        .from(ordersTable)
        .where(eq(ordersTable.id, id))
        .limit(1);

      if (!order) {
        return res.status(404).json({ success: false, message: "Pesanan tidak ditemukan" });
      }

      const [product] = await db
        .select()
        .from(productsTable)
        .where(eq(productsTable.id, order.productId))
        .limit(1);

      if (
        (role === "Pembeli" && order.buyerId !== userId) ||
        (role === "Penjual" && product?.userId !== userId)
      ) {
        return res.status(403).json({ success: false, message: "Kamu tidak memiliki akses ke pesanan ini" });
      }

      return res.status(200).json({
        success: true,
        data: { order, product },
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };

  cancelOrder = async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const buyerId = req.user!.id;

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "ID pesanan tidak valid" });
      }

      await db.transaction(async (tx) => {
        const [order] = await tx
          .select()
          .from(ordersTable)
          .where(
            and(
              eq(ordersTable.id, id),
              eq(ordersTable.buyerId, buyerId),
              eq(ordersTable.status, "Diproses")
            )
          )
          .limit(1);

        if (!order) {
          throw new Error("Pesanan tidak ditemukan atau tidak bisa dibatalkan");
        }

        const updateResult = await tx
          .update(ordersTable)
          .set({ 
            status: "Dibatalkan",
            paymentStatus: "Kedaluwarsa"
          })
          .where(
            and(
              eq(ordersTable.id, id),
              eq(ordersTable.buyerId, buyerId),
              eq(ordersTable.status, "Diproses")
            )
          );

        if (updateResult[0].affectedRows === 0) {
          throw new Error("Pesanan sudah dibatalkan");
        }

        await tx
          .update(productsTable)
          .set({
            stock: sql`${productsTable.stock} + 1`,
            status: "Tersedia",
          })
          .where(eq(productsTable.id, order.productId));
      });

      return res.status(200).json({
        success: true,
        message: "Pesanan berhasil dibatalkan dan stok dikembalikan",
      });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  };

  updateOrderStatus = async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const sellerId = req.user!.id;

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "ID pesanan tidak valid" });
      }

      const [order] = await db
        .select()
        .from(ordersTable)
        .where(eq(ordersTable.id, id))
        .limit(1);

      if (!order) {
        return res.status(404).json({ success: false, message: "Pesanan tidak ditemukan" });
      }

      const [product] = await db
        .select()
        .from(productsTable)
        .where(eq(productsTable.id, order.productId))
        .limit(1);

      if (!product || product.userId !== sellerId) {
        return res.status(403).json({ success: false, message: "Kamu tidak memiliki akses ke pesanan ini" });
      }

      if (order.status !== "Diproses") {
        return res.status(400).json({ success: false, message: "Pesanan tidak dapat diubah" });
      }

      const result = await db
        .update(ordersTable)
        .set({ status: "Dikirim" })
        .where(and(eq(ordersTable.id, id), eq(ordersTable.status, "Diproses")));

      if (result[0].affectedRows === 0) {
        return res.status(400).json({ success: false, message: "Status pesanan sudah berubah" });
      }

      return res.status(200).json({ success: true, message: "Pesanan berhasil dikirim" });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };

  completeOrder = async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const buyerId = req.user!.id;

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "ID pesanan tidak valid" });
      }

      const result = await db
        .update(ordersTable)
        .set({ status: "Selesai" })
        .where(
          and(
            eq(ordersTable.id, id),
            eq(ordersTable.buyerId, buyerId),
            eq(ordersTable.status, "Dikirim")
          )
        );

      if (result[0].affectedRows === 0) {
        return res.status(400).json({ success: false, message: "Pesanan tidak ditemukan atau belum dikirim" });
      }

      return res.status(200).json({ success: true, message: "Pesanan berhasil diselesaikan" });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };

  //Auto-Complete
  autoCompleteOrders = async (req: Request, res: Response) => {
    try { 
      const oneMinuteAgo = new Date(Date.now() - 24 *  60 * 60 * 1000); 

      const result = await db
        .update(ordersTable)
        .set({ status: "Selesai" })
        .where(
          and(
            eq(ordersTable.status, "Dikirim"),
            sql`${ordersTable.createdAt} <= ${oneMinuteAgo}` 
          )
        );

      return res.status(200).json({ 
        success: true, 
        message: `Sistem otomatis menyelesaikan ${result[0].affectedRows} pesanan.` 
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  };
}

export default new OrderController();