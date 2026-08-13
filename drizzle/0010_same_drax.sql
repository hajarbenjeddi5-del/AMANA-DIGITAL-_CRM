ALTER TABLE `files` ADD `asset_type` text DEFAULT 'asset' NOT NULL;--> statement-breakpoint
CREATE INDEX `files_workspace_asset_type_idx` ON `files` (`workspace_id`,`asset_type`);
--> statement-breakpoint
-- One-time cleanup: profile URLs identify the exact metadata records created
-- by the legacy shared uploader. Future classification never uses filenames.
UPDATE `files`
SET `asset_type` = 'avatar',
    `category` = 'Profile Avatar'
WHERE `id` IN (
  SELECT CAST(substr(`avatar_url`, instr(`avatar_url`, 'downloadId=') + 11) AS INTEGER)
  FROM `users`
  WHERE `avatar_url` LIKE '/api/files?downloadId=%'
);
