import { Request, Response } from "express";
import { snap } from "../../config/midTrans"; // Sesuaikan path config-mu

export const createPayment = async (req: Request, res: Response) => {
  try {
    const { productName, price, quantity, customerName, customerEmail } = req.body;

    // 1. Validasi Input
    if (!productName || price === undefined || quantity === undefined) {
      return res.status(400).json({ message: "Data Product belum lengkap" });
    }

    if ( 
      typeof price !== "number" ||
      typeof quantity !== "number" ||
      !Number.isSafeInteger(price) ||
      !Number.isSafeInteger(quantity) ||
      price <= 0 ||
      quantity <= 0
    ) {
      return res.status(400).json({ message: "Harga atau jumlah barang tidak valid" });
    }

    const total = price * quantity;

    if (!Number.isSafeInteger(total)) {
      return res.status(400).json({ message: "Total pembayaran tidak valid" });
    }

    // 2. Generate Order ID unik
    const orderId = `ORDER-${Date.now()}`;

    // 3. Siapkan Parameter Midtrans
    const parameter = {
      transaction_details: {
        order_id: orderId,
        gross_amount: total,
      },
      item_details: [
        {
          id: "PRODUCT-001",
          price: price,
          quantity: quantity,
          name: productName,
        },
      ],
      customer_details: {
        first_name: customerName || "Customer",
        email: customerEmail || "customer@example.com",
      },
    };

    // 4. Panggil Midtrans menggunakan library 'snap' (bukan fetch manual)
    const transaction = await snap.createTransaction(parameter);

    // 5. Kirim response ke Flutter
    return res.status(200).json({
      success: true,
      token: transaction.token,
      redirect_url: transaction.redirect_url, // Flutter butuh ini buat buka WebView
      orderId: orderId,
      total: total,
    });

  } catch (error: any) {
    console.error("Payment Error:", error);
    return res.status(500).json({ message: "Terjadi kesalahan saat membuat pembayaran" });
  }
};