import { z } from "zod";

export const createProductSchema = z.object({
    name: z
        .string()
        .min(3, "Nama produk minimal 3 karakter")
        .max(150, "Nama produk maksimal 150 karakter"),

    description: z
        .string()
        .min(10, "Deskripsi minimal 10 karakter"),

    price: z
        .coerce.number()
        .positive("Harga harus lebih dari 0"),

    stock: z
        .coerce.number()
        .int("Stok harus bilangan bulat")
        .min(0, "Stok tidak boleh minus")
        .optional()
        .default(1),

    note: z
        .string()
        .min(1, "Catatan minus wajib diisi. Ketik '-' jika tidak ada minus."),

    categoryId: z
        .coerce.number()
        .int("Kategori tidak valid")
        .positive("Kategori wajib dipilih"),
});

export const updateProductSchema = z.object({
    name: z
        .string()
        .min(3, "Nama produk minimal 3 karakter")
        .max(150, "Nama produk maksimal 150 karakter")
        .optional(),

    description: z
        .string()
        .min(10, "Deskripsi minimal 10 karakter")
        .optional(),

    price: z
        .coerce.number()
        .positive("Harga harus lebih dari 0")
        .optional(),

    stock: z
        .coerce.number()
        .int("Stok harus bilangan bulat")
        .min(0, "Stok tidak boleh minus")
        .optional(),

    note: z
        .string()
        .min(1, "Catatan minus wajib diisi")
        .optional(),

    categoryId: z
        .coerce.number()
        .int("Kategori tidak valid")
        .positive("Kategori wajib dipilih")
        .optional(),
});

export const productIdSchema = z.object({
    id: z.coerce.number().int().positive(),
});
