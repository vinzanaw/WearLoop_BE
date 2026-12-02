import { Router } from "express";
import CategoryController from "../../controller/categories/categories.controller";

const router = Router();

router.get("/", CategoryController.getCategories);

export default router;