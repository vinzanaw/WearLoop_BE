import { Request, Response } from "express";
import { loginSchema, registerSchema } from "../../validations/auth.validations";
import { db } from "../../config/db";
import { eq } from "drizzle-orm";
import { usersTable } from "../../config/schema";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export class AuthController {
    register = async (req: Request, res: Response) => {
        try {
            const validatedData = registerSchema.parse(req.body);
            const { username, email, password, role } = validatedData;

            const existingEmail = await db.query.usersTable.findFirst({
                where: eq(usersTable.email, email),
            });

            if (existingEmail) {
                return res.status(409).json({
                    success: false,
                    message: "Email sudah terdaftar",
                });
            }

            const existingUsername = await db.query.usersTable.findFirst({
                where: eq(usersTable.username, username),
            });

            if (existingUsername) {
                return res.status(409).json({
                    success: false,
                    message: "Username sudah digunakan",
                });
            }

            const hashedPassword = await bcrypt.hash(password, 10);

            const [insertedUser] = await db
                .insert(usersTable)
                .values({
                    username: username,
                    email: email,
                    password: hashedPassword,
                    role: role,
                })
                .$returningId();

            const token = jwt.sign(
                {
                    id: insertedUser.id,
                    username: username,
                    email: email,
                    role: role,
                },
                process.env.JWT_SECRET as string,
                { expiresIn: "7d" },
            );

            return res.status(201).json({
                success: true,
                message: "Registrasi berhasil!",
                data: {
                    token: token,
                    user: {
                        id: insertedUser.id,
                        username: username,
                        email: email,
                        role: role,
                        status: "Aktif",
                        imageUrl: null,
                    },
                },
            });
        } catch (error: any) {
            console.log(error);
            return res.status(500).json({
                success: false,
                message: "Internal Server Error",
                error: error.message,
            });
        }
    };

    login = async (req: Request, res: Response) => {
        try {
            const validatedData = loginSchema.parse(req.body);
            const { username, password } = validatedData;

            const user = await db.query.usersTable.findFirst({
                where: eq(usersTable.username, username),
            });

            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: "username atau password salah",
                });
            }

            const isPasswordValid = await bcrypt.compare(password, user.password);

            if (!isPasswordValid) {
                return res.status(401).json({
                    success: false,
                    message: "username atau password salah",
                });
            }

            if (user.status !== "Aktif") {
                return res.status(403).json({
                    success: false,
                    message: "Akun kamu sedang dinonaktifkan",
                });
            }

            const token = jwt.sign(
                {
                    id: user.id,
                    username: user.username,
                    email: user.email,
                    role: user.role,
                },
                process.env.JWT_SECRET as string,
                { expiresIn: "7d" },
            );

            return res.status(200).json({
                success: true,
                message: "Login berhasil!",
                data: {
                    token: token,
                    user: {
                        id: user.id,
                        username: user.username,
                        email: user.email,
                        role: user.role,
                        status: user.status,
                        imageUrl: user.imageUrl,
                    },
                },
            });
        } catch (error: any) {
            return res.status(500).json({
                success: false,
                message: "Internal server error",
                error: error.message,
            });
        }
    };
}

export default new AuthController();