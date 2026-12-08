CREATE TABLE `payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`order_id` int NOT NULL,
	`payment_method` enum('Digital','COD') NOT NULL DEFAULT 'Digital',
	`amount` decimal(12,2) NOT NULL,
	`status` enum('Menunggu','Lunas','Gagal','Kedaluwarsa') NOT NULL DEFAULT 'Menunggu',
	`payment_url` varchar(255),
	`payment_gateway_ref` varchar(100),
	`proof_of_payment_url` varchar(255),
	`paid_at` timestamp,
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `payments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `orders` ADD `seller_id` int NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `delivered_at` timestamp;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_seller_id_users_id_fk` FOREIGN KEY (`seller_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` DROP COLUMN `payment_method`;--> statement-breakpoint
ALTER TABLE `orders` DROP COLUMN `payment_url`;--> statement-breakpoint
ALTER TABLE `orders` DROP COLUMN `payment_gateway_ref`;--> statement-breakpoint
ALTER TABLE `orders` DROP COLUMN `payment_status`;