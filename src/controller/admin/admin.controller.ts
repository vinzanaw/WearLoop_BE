import { Request, Response } from "express";
import { db } from "../../config/db";
import { usersTable, productsTable, categoriesTable } from "../../config/schema";
import { eq, inArray, and, isNull } from "drizzle-orm";

export class AdminController {
  getUsers = async (req: Request, res: Response) => {
    try {
      const users = await db
        .select({
          id: usersTable.id,
          username: usersTable.username,
          email: usersTable.email,
          phone: usersTable.phone,
          address: usersTable.address,
          role: usersTable.role,
          status: usersTable.status,
          imageUrl: usersTable.imageUrl,
          createdAt: usersTable.createdAt
        })
        .from(usersTable)
        .where(inArray(usersTable.role, ["Pembeli", "Penjual"]));

      const maskedUsers = users.map((u) => ({
        ...u,
        email: u.email.replace(/(.{3})(.*)(@.*)/, "$1***$3")
      }));

      return res.status(200).json({
        success: true,
        data: maskedUsers
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        message: error.message
      });
    }
  };

  getUserById = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          success: false,
          message: "ID user tidak valid"
        });
      }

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
        .where(eq(usersTable.id, id))
        .limit(1);

      if (!user || user.role === "Admin") {
        return res.status(404).json({
          success: false,
          message: "User tidak ditemukan"
        });
      }

      let products: any[] = [];

      if (user.role === "Penjual") {
        products = await db
          .select({
            id: productsTable.id,
            name: productsTable.name,
            description: productsTable.description,
            price: productsTable.price,
            category: categoriesTable.name,
            stock: productsTable.stock,
            note: productsTable.note,
            imageUrl: productsTable.imageUrl,
            imageDetailUrl: productsTable.imageDetailUrl,
            status: productsTable.status,
            createdAt: productsTable.createdAt
          })
          .from(productsTable)
          .leftJoin(
            categoriesTable,
            eq(productsTable.categoryId, categoriesTable.id)
          )
          .where(
            and(
              eq(productsTable.userId, id),
              isNull(productsTable.deletedAt)
            )
          );
      }

      return res.status(200).json({
        success: true,
        data: { user, products }
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        message: error.message
      });
    }
  };

  suspendUser = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          success: false,
          message: "ID user tidak valid"
        });
      }

      const [user] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, id))
        .limit(1);

      if (!user || user.role === "Admin") {
        return res.status(404).json({
          success: false,
          message: "User tidak ditemukan"
        });
      }

      if (user.status === "Diblokir") {
        return res.status(400).json({
          success: false,
          message: "Akun sudah dalam keadaan suspend"
        });
      }

      await db
        .update(usersTable)
        .set({ status: "Diblokir" })
        .where(eq(usersTable.id, id));

      return res.status(200).json({
        success: true,
        message: "Akun berhasil di-suspend"
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        message: error.message
      });
    }
  };

  activateUser = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          success: false,
          message: "ID user tidak valid"
        });
      } 

      const [user] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, id))
        .limit(1);

      if (!user || user.role === "Admin") {
        return res.status(404).json({
          success: false,
          message: "User tidak ditemukan"
        });
      }

      if (user.status === "Aktif") {
        return res.status(400).json({
          success: false,
          message: "Akun sudah aktif"
        });
      }

      await db
        .update(usersTable)
        .set({ status: "Aktif" })
        .where(eq(usersTable.id, id));

      return res.status(200).json({
        success: true,
        message: "Akun berhasil diaktifkan kembali"
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        message: error.message
      });
    }
  };
}

export default new AdminController();