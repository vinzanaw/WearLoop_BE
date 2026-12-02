import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorizeRole } from "../../middleware/role.middleware";
import reportController from "../../controller/reports/report.controller";

const router = Router();

// Pembeli dan Penjual membuat laporan
router.post(
    "/",
    authenticate,
    authorizeRole("Pembeli", "Penjual"),
    reportController.createReport
);

// Melihat laporan milik sendiri
router.get(
    "/my-reports",
    authenticate,
    authorizeRole("Pembeli", "Penjual"),
    reportController.getMyReports
);

// Admin melihat semua laporan
router.get(
    "/",
    authenticate,
    authorizeRole("Admin"),
    reportController.getAllReports
);

// Admin melihat detail laporan
router.get(
    "/:id",
    authenticate,
    authorizeRole("Admin"),
    reportController.getReportById
);

// Admin menyelesaikan laporan
router.patch(
    "/:id",
    authenticate,
    authorizeRole("Admin"),
    reportController.resolveReport
);

export default router;