import { Response } from "express";
import { db } from "../../config/db";
import { reportsTable, usersTable } from "../../config/schema";
import { and, desc, eq } from "drizzle-orm";
import { AuthRequest } from "../../middleware/auth.middleware";

export class ReportsController {

    // Membuat laporan
    createReport = async (req: AuthRequest, res: Response) => {
        try {
            const reporterId = req.user!.id;
            const { reportedUserId, description } = req.body;

            const targetId = Number(reportedUserId);

            if (
                !Number.isInteger(targetId) ||
                targetId <= 0 ||
                !description?.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Data laporan belum lengkap"
                });
            }

            if (reporterId === targetId) {
                return res.status(400).json({
                    success: false,
                    message: "Kamu tidak bisa melaporkan akun sendiri"
                });
            }

            const [reportedUser] = await db.select()
                .from(usersTable)
                .where(eq(usersTable.id, targetId))
                .limit(1);

            if (!reportedUser || reportedUser.role === "Admin") {
                return res.status(404).json({
                    success: false,
                    message: "User yang dilaporkan tidak ditemukan"
                });
            }

            const [newReport] = await db.insert(reportsTable)
                .values({
                    reporterId,
                    reportedUserId: targetId,
                    description: description.trim(),
                    status: "Menunggu"
                })
                .$returningId();

            return res.status(201).json({
                success: true,
                message: "Laporan berhasil dikirim",
                reportId: newReport.id
            });

        } catch (error: any) {
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }
    };


    // Melihat laporan milik sendiri
    getMyReports = async (req: AuthRequest, res: Response) => {
        try {
            const reporterId = req.user!.id;

            const reports = await db.select()
                .from(reportsTable)
                .where(eq(reportsTable.reporterId, reporterId))
                .orderBy(desc(reportsTable.createdAt));

            return res.status(200).json({
                success: true,
                data: reports
            });

        } catch (error: any) {
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }
    };


    // Admin melihat semua laporan
    getAllReports = async (req: AuthRequest, res: Response) => {
        try {
            const reports = await db.select({
                id: reportsTable.id,
                reporterId: reportsTable.reporterId,
                reporterName: usersTable.username,
                reportedUserId: reportsTable.reportedUserId,
                description: reportsTable.description,
                status: reportsTable.status,
                adminNote: reportsTable.adminNote,
                createdAt: reportsTable.createdAt
            })
                .from(reportsTable)
                .innerJoin(
                    usersTable,
                    eq(reportsTable.reporterId, usersTable.id)
                )
                .orderBy(desc(reportsTable.createdAt));

            return res.status(200).json({
                success: true,
                data: reports
            });

        } catch (error: any) {
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }
    };


    // Admin melihat detail laporan
    getReportById = async (req: AuthRequest, res: Response) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "ID laporan tidak valid"
                });
            }

            const [report] = await db.select()
                .from(reportsTable)
                .where(eq(reportsTable.id, id))
                .limit(1);

            if (!report) {
                return res.status(404).json({
                    success: false,
                    message: "Laporan tidak ditemukan"
                });
            }

            return res.status(200).json({
                success: true,
                data: report
            });

        } catch (error: any) {
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }
    };


    // Admin menyelesaikan laporan
    resolveReport = async (req: AuthRequest, res: Response) => {
        try {
            const id = Number(req.params.id);
            const { adminNote } = req.body;

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "ID laporan tidak valid"
                });
            }

            const [report] = await db.select()
                .from(reportsTable)
                .where(eq(reportsTable.id, id))
                .limit(1);

            if (!report) {
                return res.status(404).json({
                    success: false,
                    message: "Laporan tidak ditemukan"
                });
            }

            if (report.status === "Selesai") {
                return res.status(400).json({
                    success: false,
                    message: "Laporan sudah diselesaikan"
                });
            }

            await db.update(reportsTable)
                .set({
                    status: "Selesai",
                    adminNote: adminNote?.trim() || null
                })
                .where(
                    and(
                        eq(reportsTable.id, id),
                        eq(reportsTable.status, "Menunggu")
                    )
                );

            return res.status(200).json({
                success: true,
                message: "Laporan berhasil diselesaikan"
            });

        } catch (error: any) {
            return res.status(500).json({
                success: false,
                message: error.message
            });
        }
    };
}

export default new ReportsController();