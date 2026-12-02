import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import UserController from "../../controller/user/user.controller";
import { uploadSingleImage } from "../../middleware/upload.middleware";

const router = Router();

router.get(
  "/profile",
  authenticate,
  UserController.getProfile
);

router.put(
  "/profile",
  authenticate,
  uploadSingleImage,
  UserController.updateProfile
);

export default router;