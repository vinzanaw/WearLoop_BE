
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import productsController from "../../controller/products/products.controller";
import { uploadProductImages } from "../../middleware/upload.middleware";
import { authorizeRole } from "../../middleware/role.middleware";

const router = Router();

// Menampilkan semua produk
router.get("/", productsController.getProducts);

// Menampilkan toko penjual
router.get(
  "/seller/:sellerId",
  productsController.getSellerStore
);

// Menampilkan produk milik penjual yang sedang login
router.get(
  "/my-products",
  authenticate,
  authorizeRole("Penjual"),
  productsController.getMyProducts
);

// Detail produk
router.get("/:id", productsController.getProductById);

// Tambah produk
router.post(
  "/",
  authenticate,
  authorizeRole("Penjual"),
  uploadProductImages,
  productsController.createProduct
);

// Update produk termasuk foto
router.put(
  "/:id",
  authenticate,
  authorizeRole("Penjual"),
  uploadProductImages,
  productsController.updateProduct
);

// Soft delete produk
router.delete(
  "/:id",
  authenticate,
  authorizeRole("Penjual"),
  productsController.deleteProduct
);

export default router;
