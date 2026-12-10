import multer from "multer";

const storage = multer.memoryStorage();

const imageFileFilter = (req: any, file: any, cb: any) => {
  console.log("=== IMAGE UPLOAD ===");
  console.log("Original Name:", file.originalname);
  console.log("Mimetype:", file.mimetype);
  console.log("Field Name:", file.fieldname);

  if (file.mimetype && file.mimetype.startsWith("image/")) {
    cb(null, true);
  } else {
    console.log("FILE DITOLAK:", file.mimetype);
    cb(new Error("Hanya file gambar yang diperbolehkan"));
  }
};

export const uploadProductImages = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: imageFileFilter,
}).fields([
  { name: "image", maxCount: 1 },
  { name: "imageDetail", maxCount: 1 },
]);

export const uploadSingleImage = multer({
  storage: storage,
  limits: {
    fileSize: 2 * 1024 * 1024,
  },
  fileFilter: imageFileFilter,
}).single("image");
