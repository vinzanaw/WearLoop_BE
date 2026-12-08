CREATE TABLE `categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(50) NOT NULL,
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `categories_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`buyer_id` int NOT NULL,
	`product_id` int NOT NULL,
	`recipient_name` varchar(100) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`shipping_address` text NOT NULL,
	`shipping_method` enum('Ambil di Toko','GoSend') NOT NULL DEFAULT 'Ambil di Toko',
	`shipping_cost` int NOT NULL DEFAULT 0,
	`payment_method` enum('Digital','COD') NOT NULL DEFAULT 'Digital',
	`payment_url` varchar(255),
	`payment_gateway_ref` varchar(100),
	`payment_status` enum('Menunggu','Lunas','Gagal','Kedaluwarsa') NOT NULL DEFAULT 'Menunggu',
	`total_price` decimal(12,2) NOT NULL,
	`status` enum('Menunggu','Diproses','Dikirim','Selesai','Dibatalkan') NOT NULL DEFAULT 'Menunggu',
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `orders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(150) NOT NULL,
	`description` text,
	`price` decimal(12,2) NOT NULL,
	`category_id` int NOT NULL,
	`stock` int NOT NULL DEFAULT 1,
	`note` text,
	`image_url` varchar(255) NOT NULL,
	`image_public_id` varchar(255) NOT NULL,
	`image_detail_url` varchar(255) NOT NULL,
	`image_detail_public_id` varchar(255) NOT NULL,
	`status` enum('Tersedia','Habis') NOT NULL DEFAULT 'Tersedia',
	`user_id` int NOT NULL,
	`created_at` timestamp DEFAULT (now()),
	`updated_at` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	CONSTRAINT `products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`reporter_id` int NOT NULL,
	`reported_user_id` int NOT NULL,
	`description` text NOT NULL,
	`status` enum('Menunggu','Selesai') NOT NULL DEFAULT 'Menunggu',
	`admin_note` text,
	`created_at` timestamp DEFAULT (now()),
	`updated_at` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`username` varchar(100) NOT NULL,
	`email` varchar(100) NOT NULL,
	`password` varchar(255) NOT NULL,
	`address` text,
	`phone` varchar(20),
	`image_url` varchar(255),
	`image_public_id` varchar(255),
	`role` enum('Pembeli','Penjual','Admin') NOT NULL DEFAULT 'Pembeli',
	`status` enum('Aktif','Diblokir') NOT NULL DEFAULT 'Aktif',
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_buyer_id_users_id_fk` FOREIGN KEY (`buyer_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reports` ADD CONSTRAINT `reports_reporter_id_users_id_fk` FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reports` ADD CONSTRAINT `reports_reported_user_id_users_id_fk` FOREIGN KEY (`reported_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;