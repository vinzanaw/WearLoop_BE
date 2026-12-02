import { Response, NextFunction } from "express";
import { AuthRequest } from "./auth.middleware";

type Role = "Pembeli" | "Penjual" | "Admin";

export const authorizeRole = (...allowedRoles: Role[]) => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        const user = req.user;

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Akses ditolak. Silakan login terlebih dahulu."
            });
        }

        if (!allowedRoles.includes(user.role as Role)) {
            return res.status(403).json({
                success: false,
                message: `Akses ditolak. Fitur ini hanya untuk: ${allowedRoles.join(", ")}.`
            });
        }

        next();
    };
};
