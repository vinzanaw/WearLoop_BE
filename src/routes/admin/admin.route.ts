import { Router } from "express";
import AdminController from "../../controller/admin/admin.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { authorizeRole } from "../../middleware/role.middleware";

const router = Router();

router.use(authenticate, authorizeRole("Admin"));

router.get("/users", AdminController.getUsers);
router.get("/users/:id", AdminController.getUserById);
router.patch("/users/:id/suspend", AdminController.suspendUser);
router.patch("/users/:id/activate", AdminController.activateUser);

export default router;