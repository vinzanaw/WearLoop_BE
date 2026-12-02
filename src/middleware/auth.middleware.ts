import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { usersTable } from "../config/schema";
import { db } from "../config/db";

export interface AuthRequest extends Request {
    user?: {
        id: number;
        username: string;
        email: string;
        role: string;
    };
}

export const authenticate = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Sesi habis, silahkan login kembali"
        });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET || "Hai Nana"
        ) as AuthRequest["user"];

        if (!decoded?.id) {
            return res.status(403).json({
                success: false,
                message: "Token tidak valid"
            });
        }

        const user = await db.query.usersTable.findFirst({
            where: eq(usersTable.id, decoded.id)
        });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Akun tidak ditemukan"
            });
        }

        if (user.status !== "Aktif") {
            return res.status(403).json({
                success: false,
                message: "Akun kamu sedang dinonaktifkan"
            });
        }

        req.user = {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role
        };

        next();
    } catch (error) {
        return res.status(403).json({
            success: false,
            message: "Token tidak valid"
        });
    }
};
