import { z } from "zod";
import {
    SHIPPING_METHODS,
    PAYMENT_METHODS
} from "../config/schema";

// Validasi checkout
export const createOrderSchema = z.object({
    productId: z.coerce
        .number()
        .int("Produk tidak valid")
        .positive("Produk wajib dipilih"),

    recipientName: z.string()
        .trim()
        .min(3, "Nama penerima minimal 3 karakter")
        .max(100, "Nama penerima maksimal 100 karakter"),

    phone: z.string()
        .trim()
        .min(10, "Nomor telepon minimal 10 karakter")
        .max(15, "Nomor telepon maksimal 15 karakter"),

    shippingAddress: z.string()
        .trim()
        .min(10, "Alamat pengiriman minimal 10 karakter"),

    shippingMethod: z.enum(SHIPPING_METHODS),
    paymentMethod: z.enum(PAYMENT_METHODS)
});

// Validasi ID pesanan
export const orderIdSchema = z.object({
    id: z.coerce
        .number()
        .int("ID pesanan tidak valid")
        .positive("ID pesanan tidak valid")
});