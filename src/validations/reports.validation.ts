import { z } from "zod";

export const createReportSchema = z.object({
    reportedUserId: z.coerce
        .number()
        .int("User tidak valid")
        .positive("User wajib dipilih"),

    description: z.string()
        .trim()
        .min(10, "Alasan laporan minimal 10 karakter")
        .max(1000, "Alasan laporan maksimal 1000 karakter")
});

export const resolveReportSchema = z.object({
    adminNote: z.string()
        .trim()
        .min(3, "Catatan admin minimal 3 karakter")
        .max(1000, "Catatan admin maksimal 1000 karakter")
});

export const reportIdSchema = z.object({
    id: z.coerce.number()
        .int("ID laporan tidak valid")
        .positive("ID laporan tidak valid")
});