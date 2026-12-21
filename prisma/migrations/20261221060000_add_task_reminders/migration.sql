-- AlterTable
ALTER TABLE `Task`
    ADD COLUMN `muteReminders` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `futureNotifiedAt` DATETIME(3) NULL,
    ADD COLUMN `dueSoonNotifiedAt` DATETIME(3) NULL,
    ADD COLUMN `overdueReminderStage` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `lastOverdueNotifiedAt` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `Task_muteReminders_status_dueDate_idx` ON `Task`(`muteReminders`, `status`, `dueDate`);
