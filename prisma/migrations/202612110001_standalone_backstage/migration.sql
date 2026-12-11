ALTER TABLE `ProcessingJob` MODIFY COLUMN `type` ENUM('PROCESS_MEDIA', 'PUBLISH_PROJECT', 'UNPUBLISH_PROJECT', 'DELETE_MEDIA', 'PUBLISH_BACKSTAGE') NOT NULL;

CREATE TABLE `BackstageMedia` (
  `id` VARCHAR(191) NOT NULL,
  `mediaId` VARCHAR(191) NOT NULL,
  `title` VARCHAR(191) NOT NULL DEFAULT '',
  `alt` VARCHAR(191) NOT NULL DEFAULT '',
  `caption` TEXT NOT NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `visible` BOOLEAN NOT NULL DEFAULT true,
  `revision` INTEGER NOT NULL DEFAULT 0,
  `publishedRevision` INTEGER NULL,
  `publicSnapshot` JSON NULL,
  `publicationError` TEXT NULL,
  `publishedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `BackstageMedia_mediaId_key` (`mediaId`),
  INDEX `BackstageMedia_visible_sortOrder_createdAt_idx` (`visible`, `sortOrder`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `BackstageMedia_mediaId_fkey` FOREIGN KEY (`mediaId`) REFERENCES `Media` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
