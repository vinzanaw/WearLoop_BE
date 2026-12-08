
import { Request, Response } from "express";
import { db } from "../../config/db";
import {
  productsTable,
  categoriesTable,
  usersTable
} from "../../config/schema";
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  deleteFromCloudinary,
  uploadToCloudinary
} from "../../services/cloudinary.services";
import {
  createProductSchema,
  productIdSchema,
  updateProductSchema
} from "../../validations/products.validation";

export class ProductController {
  // TAMBAH PRODUK
  createProduct = async (req: Request, res: Response) => {
    try {
      const validateData = createProductSchema.parse(req.body);
      const {
        name,
        description,
        price,
        note,
        categoryId,
        stock
      } = validateData;

      const userId = (req as any).user.id;

      const files = req.files as {
        image?: Express.Multer.File[];
        imageDetail?: Express.Multer.File[];
      };

      const imageFile = files?.image?.[0];
      const imageDetailFile = files?.imageDetail?.[0];

      if (!imageFile || !imageDetailFile) {
        return res.status(400).json({
          success: false,
          message: "Foto produk dan foto detail wajib diisi"
        });
      }

      const imageResult = await uploadToCloudinary(imageFile.buffer);
      const imageDetailResult = await uploadToCloudinary(
        imageDetailFile.buffer
      );

      const [inserted] = await db
        .insert(productsTable)
        .values({
          name,
          description,
          price: String(price),
          categoryId,
          stock,
          note,
          imageUrl: imageResult.secure_url,
          imagePublicId: imageResult.public_id,
          imageDetailUrl: imageDetailResult.secure_url,
          imageDetailPublicId: imageDetailResult.public_id,
          status: stock > 0 ? "Tersedia" : "Habis",
          userId
        })
        .$returningId();

      const [newProduct] = await db
        .select({
          id: productsTable.id,
          name: productsTable.name,
          description: productsTable.description,
          price: productsTable.price,
          stock: productsTable.stock,
          categoryId: productsTable.categoryId,
          note: productsTable.note,
          imageUrl: productsTable.imageUrl,
          imageDetailUrl: productsTable.imageDetailUrl,
          status: productsTable.status,
          userId: productsTable.userId,
          createdAt: productsTable.createdAt,
          updatedAt: productsTable.updatedAt,
          seller: usersTable.username,
          sellerId: productsTable.userId,
          sellerImage: usersTable.imageUrl,
          category: categoriesTable.name
        })
        .from(productsTable)
        .leftJoin(usersTable, eq(productsTable.userId, usersTable.id))
        .leftJoin(
          categoriesTable,
          eq(productsTable.categoryId, categoriesTable.id)
        )
        .where(eq(productsTable.id, inserted.id));

      return res.status(201).json({
        success: true,
        message: "Produk berhasil ditambahkan",
        data: newProduct
      });
    } catch (error) {
      console.log("Create product error:", error);

      return res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server"
      });
    }
  };

  // MENAMPILKAN SEMUA PRODUK
  getProducts = async (req: Request, res: Response) => {
    try {
      const products = await db
        .select({
          id: productsTable.id,
          name: productsTable.name,
          description: productsTable.description,
          price: productsTable.price,
          stock: productsTable.stock,
          note: productsTable.note,
          imageUrl: productsTable.imageUrl,
          imageDetailUrl: productsTable.imageDetailUrl,
          status: productsTable.status,
          category: categoriesTable.name,
          seller: usersTable.username,
          sellerId: productsTable.userId,
          sellerImage: usersTable.imageUrl
        })
        .from(productsTable)
        .leftJoin(
          categoriesTable,
          eq(productsTable.categoryId, categoriesTable.id)
        )
        .leftJoin(
          usersTable,
          eq(productsTable.userId, usersTable.id)
        )
        .where(isNull(productsTable.deletedAt))
        .orderBy(desc(productsTable.id));

      return res.status(200).json({
        success: true,
        message: "Produk berhasil ditampilkan",
        data: { products }
      });
    } catch (error) {
      console.log("Get products error:", error);

      return res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server"
      });
    }
  };

  // DETAIL PRODUK
  getProductById = async (req: Request, res: Response) => {
    try {
      const { id } = productIdSchema.parse(req.params);

      const [product] = await db
        .select({
          id: productsTable.id,
          name: productsTable.name,
          description: productsTable.description,
          price: productsTable.price,
          stock: productsTable.stock,
          note: productsTable.note,
          imageUrl: productsTable.imageUrl,
          imageDetailUrl: productsTable.imageDetailUrl,
          status: productsTable.status,
          category: categoriesTable.name,
          seller: usersTable.username,
          sellerId: productsTable.userId,
          sellerImage: usersTable.imageUrl
        })
        .from(productsTable)
        .leftJoin(
          categoriesTable,
          eq(productsTable.categoryId, categoriesTable.id)
        )
        .leftJoin(
          usersTable,
          eq(productsTable.userId, usersTable.id)
        )
        .where(
          and(
            eq(productsTable.id, id),
            isNull(productsTable.deletedAt)
          )
        )
        .limit(1);

      if (!product) {
        return res.status(404).json({
          success: false,
          message: "Produk tidak ditemukan"
        });
      }

      return res.status(200).json({
        success: true,
        message: "Detail produk berhasil ditampilkan",
        data: { product }
      });
    } catch (error) {
      console.log("Get product error:", error);

      return res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server"
      });
    }
  };

  // PRODUK MILIK PENJUAL
  getMyProducts = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user.id;

      const products = await db
        .select({
          id: productsTable.id,
          name: productsTable.name,
          description: productsTable.description,
          price: productsTable.price,
          stock: productsTable.stock,
          note: productsTable.note,
          imageUrl: productsTable.imageUrl,
          imageDetailUrl: productsTable.imageDetailUrl,
          status: productsTable.status,
          category: categoriesTable.name,
          seller: usersTable.username,
          sellerId: productsTable.userId,
          sellerImage: usersTable.imageUrl
        })
        .from(productsTable)
        .leftJoin(
          categoriesTable,
          eq(productsTable.categoryId, categoriesTable.id)
        )
        .leftJoin(
          usersTable,
          eq(productsTable.userId, usersTable.id)
        )
        .where(
          and(
            eq(productsTable.userId, userId),
            isNull(productsTable.deletedAt)
          )
        )
        .orderBy(desc(productsTable.id));

      return res.status(200).json({
        success: true,
        message: "Produk toko berhasil ditampilkan",
        data: { products }
      });
    } catch (error) {
      console.log("Get my products error:", error);

      return res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server"
      });
    }
  };

  // MENAMPILKAN TOKO PENJUAL
  getSellerStore = async (req: Request, res: Response) => {
    try {
      const sellerId = Number(req.params.sellerId);

      if (!Number.isInteger(sellerId) || sellerId <= 0) {
        return res.status(400).json({
          success: false,
          message: "ID penjual tidak valid"
        });
      }

      const [seller] = await db
        .select({
          id: usersTable.id,
          username: usersTable.username,
          imageUrl: usersTable.imageUrl,
          status: usersTable.status,
          role: usersTable.role
        })
        .from(usersTable)
        .where(eq(usersTable.id, sellerId))
        .limit(1);

      if (!seller || seller.role !== "Penjual") {
        return res.status(404).json({
          success: false,
          message: "Penjual tidak ditemukan"
        });
      }

      const products = await db
        .select({
          id: productsTable.id,
          name: productsTable.name,
          description: productsTable.description,
          price: productsTable.price,
          stock: productsTable.stock,
          note: productsTable.note,
          imageUrl: productsTable.imageUrl,
          imageDetailUrl: productsTable.imageDetailUrl,
          status: productsTable.status,
          category: categoriesTable.name,
          seller: usersTable.username,
          sellerId: productsTable.userId,
          sellerImage: usersTable.imageUrl
        })
        .from(productsTable)
        .leftJoin(
          categoriesTable,
          eq(productsTable.categoryId, categoriesTable.id)
        )
        .leftJoin(
          usersTable,
          eq(productsTable.userId, usersTable.id)
        )
        .where(
          and(
            eq(productsTable.userId, sellerId),
            isNull(productsTable.deletedAt)
          )
        )
        .orderBy(desc(productsTable.id));

      return res.status(200).json({
        success: true,
        message: "Toko penjual berhasil ditampilkan",
        data: {
          seller: {
            id: seller.id,
            username: seller.username,
            imageUrl: seller.imageUrl,
            status: seller.status
          },
          products
        }
      });
    } catch (error) {
      console.log("Get seller store error:", error);

      return res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server"
      });
    }
  };

  // UPDATE PRODUK DAN FOTO
  updateProduct = async (req: Request, res: Response) => {
    try {
      const { id } = productIdSchema.parse(req.params);
      const validateData = updateProductSchema.parse(req.body);

      const {
        name,
        description,
        price,
        note,
        categoryId,
        stock
      } = validateData;

      const userId = (req as any).user.id;

      const [existingProduct] = await db
        .select()
        .from(productsTable)
        .where(
          and(
            eq(productsTable.id, id),
            eq(productsTable.userId, userId),
            isNull(productsTable.deletedAt)
          )
        )
        .limit(1);

      if (!existingProduct) {
        return res.status(404).json({
          success: false,
          message: "Produk tidak ditemukan atau bukan milik Anda"
        });
      }

      const files = req.files as {
        image?: Express.Multer.File[];
        imageDetail?: Express.Multer.File[];
      };

      const imageFile = files?.image?.[0];
      const imageDetailFile = files?.imageDetail?.[0];

      let imageUrl = existingProduct.imageUrl;
      let imagePublicId = existingProduct.imagePublicId;
      let imageDetailUrl = existingProduct.imageDetailUrl;
      let imageDetailPublicId = existingProduct.imageDetailPublicId;

      if (imageFile) {
        const imageResult = await uploadToCloudinary(imageFile.buffer);

        imageUrl = imageResult.secure_url;
        imagePublicId = imageResult.public_id;

        if (existingProduct.imagePublicId) {
          await deleteFromCloudinary(existingProduct.imagePublicId);
        }
      }

      if (imageDetailFile) {
        const imageDetailResult = await uploadToCloudinary(
          imageDetailFile.buffer
        );

        imageDetailUrl = imageDetailResult.secure_url;
        imageDetailPublicId = imageDetailResult.public_id;

        if (existingProduct.imageDetailPublicId) {
          await deleteFromCloudinary(
            existingProduct.imageDetailPublicId
          );
        }
      }

      const newStock = stock ?? existingProduct.stock;

      await db
        .update(productsTable)
        .set({
          ...(name !== undefined && { name }),
          ...(description !== undefined && { description }),
          ...(price !== undefined && { price: String(price) }),
          ...(note !== undefined && { note }),
          ...(categoryId !== undefined && { categoryId }),
          ...(stock !== undefined && { stock }),
          status: newStock > 0 ? "Tersedia" : "Habis",
          ...(imageFile && {
            imageUrl,
            imagePublicId
          }),
          ...(imageDetailFile && {
            imageDetailUrl,
            imageDetailPublicId
          })
        })
        .where(
          and(
            eq(productsTable.id, id),
            eq(productsTable.userId, userId),
            isNull(productsTable.deletedAt)
          )
        );

      return res.status(200).json({
        success: true,
        message: "Produk berhasil diperbarui"
      });
    } catch (error) {
      console.log("Update product error:", error);

      return res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server"
      });
    }
  };

  // SOFT DELETE PRODUK
  deleteProduct = async (req: Request, res: Response) => {
    try {
      const { id } = productIdSchema.parse(req.params);
      const userId = (req as any).user.id;

      const [existingProduct] = await db
        .select()
        .from(productsTable)
        .where(
          and(
            eq(productsTable.id, id),
            eq(productsTable.userId, userId),
            isNull(productsTable.deletedAt)
          )
        )
        .limit(1);

      if (!existingProduct) {
        return res.status(404).json({
          success: false,
          message: "Produk tidak ditemukan atau bukan milik Anda"
        });
      }

      await db
        .update(productsTable)
        .set({
          deletedAt: new Date()
        })
        .where(
          and(
            eq(productsTable.id, id),
            eq(productsTable.userId, userId),
            isNull(productsTable.deletedAt)
          )
        );

      return res.status(200).json({
        success: true,
        message: "Produk berhasil dihapus"
      });
    } catch (error) {
      console.log("Delete product error:", error);

      return res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server"
      });
    }
  };
}

export default new ProductController();