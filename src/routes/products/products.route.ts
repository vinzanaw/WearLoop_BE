import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import productsController from "../../controller/products/products.controller";
import { uploadProductImages } from "../../middleware/upload.middleware";
import { authorizeRole } from "../../middleware/role.middleware";

const router = Router();

router.get("/", productsController.getProducts);

router.get(
  "/my-products", 
  authenticate, 
  authorizeRole("Penjual"), 
  productsController.getMyProducts
);

router.get("/:id", productsController.getProductById);

router.post(
  "/",
  authenticate,
  authorizeRole("Penjual"),
  uploadProductImages,
  productsController.createProduct,
);

router.put(
  "/:id",
  authenticate,
  authorizeRole("Penjual"),
  uploadProductImages,
  productsController.updateProduct,
);

router.delete(
  "/:id",
  authenticate,
  authorizeRole("Penjual"),
  productsController.deleteProduct,
);

export default router;