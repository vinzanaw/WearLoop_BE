import { z } from "zod";
import { REGISTER_ROLES } from "../config/schema";

export const registerSchema = z.object({
    username: z.string().min(3),
    email: z.string().email(),
    password: z.string().min(6),
    role: z.enum(REGISTER_ROLES).optional().default("Pembeli"),
});

export const loginSchema = z.object({
    username: z.string(),
    password: z.string().min(6)
});