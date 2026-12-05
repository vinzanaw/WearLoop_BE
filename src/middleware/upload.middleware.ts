import multer from "multer";

const storage = multer.memoryStorage();

const imageFilter = (req: any, file: any, cb: any) => {
 const isImageMime = file.mimetype.startsWith("image/");
 const isImageExtension = /\.(jpg|jpeg|png|webp)$/i.test(file.originalname);

 if (isImageMime || isImageExtension) {
  cb(null, true);
 } else {
  cb(new Error("Hanya file gambar yang diperbolehkan"));
 }
};

export const uploadProductImages = multer({
 storage: storage,
 limits: {
  fileSize: 5 * 1024 * 1024,
 },
 fileFilter: imageFilter,
}).fields([
 { name: "image", maxCount: 1 },
 { name: "imageDetail", maxCount: 1 },
]);

export const uploadSingleImage = multer({
 storage: storage,
 limits: {
  fileSize: 2 * 1024 * 1024,
 },
 fileFilter: imageFilter,
}).single("image");
