import { mysqlTable, int, varchar, text, timestamp, decimal, mysqlEnum } from "drizzle-orm/mysql-core";

export const USER_ROLES = ["Pembeli", "Penjual", "Admin"] as const;
export const REGISTER_ROLES = ["Pembeli", "Penjual"] as const; 
export const USER_STATUS = ["Aktif", "Diblokir"] as const; 
export const PRODUCT_STATUS = ["Tersedia", "Habis"] as const;
export const ORDER_STATUS = ["Diproses", "Dikirim", "Selesai", "Dibatalkan"] as const;
export const REPORT_STATUS = ["Menunggu", "Selesai"] as const;
export const SHIPPING_METHODS = ["Ambil di Toko", "GoSend"] as const;
export const PAYMENT_METHODS = ["Digital", "COD"] as const;
export const PAYMENT_STATUS = ["Menunggu", "Lunas", "Gagal", "Kedaluwarsa"] as const;

// 1. TABEL USERS 
export const usersTable = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  username: varchar("username", { length: 100 }).notNull(),
  email: varchar("email", { length: 100 }).notNull().unique(),
  password: varchar("password", { length: 255 }).notNull(),
  address: text("address"),
  phone: varchar("phone", { length: 20 }),
  imageUrl: varchar("image_url", { length: 255 }),
  imagePublicId: varchar("image_public_id", { length: 255 }),
  role: mysqlEnum("role", USER_ROLES).notNull().default("Pembeli"),
  status: mysqlEnum("status", USER_STATUS).notNull().default("Aktif"),
  createdAt: timestamp("created_at").defaultNow(),
});

// 2. TABEL CATEGORIES
export const categoriesTable = mysqlTable("categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 50 }).notNull().unique(),
  createdAt: timestamp("created_at").defaultNow(),
});

// 3. TABEL PRODUCTS
export const productsTable = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  description: text("description"),
  price: decimal("price", { precision: 12, scale: 2 }).notNull(),
  categoryId: int("category_id").notNull().references(() => categoriesTable.id, { onDelete: "restrict" }),
  stock: int("stock").notNull().default(1),
  note: text("note"),
  imageUrl: varchar("image_url", { length: 255 }).notNull(),
  imagePublicId: varchar("image_public_id", { length: 255 }).notNull(),
  imageDetailUrl: varchar("image_detail_url", { length: 255 }).notNull(),
  imageDetailPublicId: varchar("image_detail_public_id", { length: 255 }).notNull(),
  status: mysqlEnum("status", PRODUCT_STATUS).notNull().default("Tersedia"),
  userId: int("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  deletedAt: timestamp("deleted_at"),
});

// 4. TABEL ORDERS
export const ordersTable = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  buyerId: int("buyer_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  productId: int("product_id").notNull().references(() => productsTable.id, { onDelete: "cascade" }),
  recipientName: varchar("recipient_name", { length: 100 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull(),
  shippingAddress: text("shipping_address").notNull(),
  shippingMethod: mysqlEnum("shipping_method", SHIPPING_METHODS).notNull().default("Ambil di Toko"),
  shippingCost: int("shipping_cost").notNull().default(0),
  paymentMethod: mysqlEnum("payment_method", PAYMENT_METHODS).notNull().default("Digital"),
  paymentUrl: varchar("payment_url", { length: 255 }),
  paymentGatewayRef: varchar("payment_gateway_ref", { length: 100 }),
  paymentStatus: mysqlEnum("payment_status", PAYMENT_STATUS).notNull().default("Menunggu"),
  totalPrice: decimal("total_price", { precision: 12, scale: 2 }).notNull(),
  status: mysqlEnum("status", ORDER_STATUS).notNull().default("Diproses"), 
  createdAt: timestamp("created_at").defaultNow(),
});

// 5. TABEL REPORTS
export const reportsTable = mysqlTable("reports", {
  id: int("id").autoincrement().primaryKey(),
  reporterId: int("reporter_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  reportedUserId: int("reported_user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  status: mysqlEnum("status", REPORT_STATUS).notNull().default("Menunggu"),
  adminNote: text("admin_note"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});