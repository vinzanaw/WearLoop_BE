import { Response } from "express";
import { db } from "../../config/db";
import { usersTable } from "../../config/schema";
import { eq, and, ne } from "drizzle-orm"; // Tambah 'and' dan 'ne' (not equal)
import { AuthRequest } from "../../middleware/auth.middleware";
import { deleteFromCloudinary, uploadToCloudinary } from "../../services/cloudinary.services";

export class UserController {
    getProfile = async (req: AuthRequest, res: Response) => {
        try {
            const userId = req.user!.id;

            const [user] = await db
                .select({
                    id: usersTable.id,
                    username: usersTable.username,
                    email: usersTable.email,
                    phone: usersTable.phone,
                    address: usersTable.address,
                    imageUrl: usersTable.imageUrl,
                    role: usersTable.role,
                    status: usersTable.status,
                    createdAt: usersTable.createdAt
                })
                .from(usersTable)
                .where(eq(usersTable.id, userId))
                .limit(1);

            if (!user) {
                return res.status(404).json({ success: false, message: "User tidak ditemukan" });
            }

            return res.status(200).json({ success: true, data: user });
        } catch (error: any) {
            return res.status(500).json({ success: false, message: error.message });
        }
    };

    updateProfile = async (req: AuthRequest, res: Response) => {
        try {
            const userId = req.user!.id;
            const { username, email, phone, address } = req.body;

            const [user] = await db
                .select()
                .from(usersTable)
                .where(eq(usersTable.id, userId))
                .limit(1);

            if (!user) {
                return res.status(404).json({ success: false, message: "User tidak ditemukan" });
            }

            // PRO-TIP: Cek apakah email/username baru udah dipakai orang lain
            if (email && email !== user.email) {
                const [existingEmail] = await db.select().from(usersTable)
                    .where(and(eq(usersTable.email, email), ne(usersTable.id, userId)));
                if (existingEmail) {
                    return res.status(409).json({ success: false, message: "Email sudah digunakan oleh akun lain" });
                }
            }

            if (username && username !== user.username) {
                const [existingUsername] = await db.select().from(usersTable)
                    .where(and(eq(usersTable.username, username), ne(usersTable.id, userId)));
                if (existingUsername) {
                    return res.status(409).json({ success: false, message: "Username sudah digunakan oleh akun lain" });
                }
            }

            let imageUrl = user.imageUrl;
            let imagePublicId = user.imagePublicId;

            if (req.file) {
                const image = await uploadToCloudinary(req.file.buffer);
                imageUrl = image.secure_url;
                imagePublicId = image.public_id;
            }

            await db
                .update(usersTable)
                .set({
                    username: username ?? user.username,
                    email: email ?? user.email,
                    phone: phone ?? user.phone,
                    address: address ?? user.address,
                    imageUrl,
                    imagePublicId
                })
                .where(eq(usersTable.id, userId));

            if (req.file && user.imagePublicId) {
                await deleteFromCloudinary(user.imagePublicId);
            }

            return res.status(200).json({ success: true, message: "Profile berhasil diperbarui" });

        } catch (error: any) {
            return res.status(500).json({ success: false, message: error.message });
        }
    };
}

export default new UserController();