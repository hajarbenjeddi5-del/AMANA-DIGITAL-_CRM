-- Populate the canonical Amana workspace at migration time. Running this as a
-- D1 migration avoids races between the dashboard's parallel first requests.
INSERT INTO `workspaces` (`name`, `created_at`)
SELECT 'Amana Digital', unixepoch()
WHERE NOT EXISTS (SELECT 1 FROM `workspaces`);--> statement-breakpoint

UPDATE `users`
SET `name` = 'Chaimae', `username` = 'chaimae', `email` = 'chaimae@amanadigital.ma',
    `role` = 'INTERN', `department` = 'Content Creation',
    `workspace_id` = (SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE `email` = 'imane@amanadigital.ma'
  AND NOT EXISTS (SELECT 1 FROM `users` WHERE `email` = 'chaimae@amanadigital.ma');--> statement-breakpoint

INSERT INTO `users` (`name`,`username`,`email`,`role`,`password_hash`,`department`,`workspace_id`,`weekly_capacity_hours`)
SELECT 'Hiba','hiba-benjeddi','hibabenjeddi5@gmail.com','EMPLOYEE',
       (SELECT `password_hash` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),
       'Web Development Intern',(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1),40
WHERE NOT EXISTS (SELECT 1 FROM `users` WHERE `email`='hibabenjeddi5@gmail.com');--> statement-breakpoint
INSERT INTO `users` (`name`,`username`,`email`,`role`,`password_hash`,`department`,`workspace_id`,`weekly_capacity_hours`)
SELECT 'Amine','amine-intern','amine@amanadigital.ma','INTERN',
       (SELECT `password_hash` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),
       'Web Development Intern',(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1),40
WHERE NOT EXISTS (SELECT 1 FROM `users` WHERE `email`='amine@amanadigital.ma');--> statement-breakpoint
INSERT INTO `users` (`name`,`username`,`email`,`role`,`password_hash`,`department`,`workspace_id`,`weekly_capacity_hours`)
SELECT 'Chaimae','chaimae','chaimae@amanadigital.ma','INTERN',
       (SELECT `password_hash` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),
       'Content Creation',(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1),40
WHERE NOT EXISTS (SELECT 1 FROM `users` WHERE `email`='chaimae@amanadigital.ma');--> statement-breakpoint

UPDATE `users` SET `workspace_id`=(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE `workspace_id` IS NULL;--> statement-breakpoint

INSERT INTO `clients` (`name`,`company`,`phone`,`email`,`service`,`status`,`created_at`,`workspace_id`)
SELECT 'Traversa Logistics','Traversa Logistics','+212 6 10 00 00 01','contact@traversa.ma','Digital Marketing','Active',1782864000,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `clients` WHERE `company`='Traversa Logistics');--> statement-breakpoint
INSERT INTO `clients` (`name`,`company`,`phone`,`email`,`service`,`status`,`created_at`,`workspace_id`)
SELECT 'Beauty Lounge Agadir','Beauty Lounge Agadir','+212 6 10 00 00 02','contact@beautylounge.ma','Social Media','Active',1782950400,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `clients` WHERE `company`='Beauty Lounge Agadir');--> statement-breakpoint
INSERT INTO `clients` (`name`,`company`,`phone`,`email`,`service`,`status`,`created_at`,`workspace_id`)
SELECT 'Wild Morocco Adventures','Wild Morocco Adventures','+212 6 10 00 00 03','contact@wildmorocco.ma','Website Development','Active',1783036800,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `clients` WHERE `company`='Wild Morocco Adventures');--> statement-breakpoint
INSERT INTO `clients` (`name`,`company`,`phone`,`email`,`service`,`status`,`created_at`,`workspace_id`)
SELECT 'Doctor Plus','Doctor Plus','+212 6 10 00 00 04','contact@doctorplus.ma','Website Development','Active',1783123200,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `clients` WHERE `company`='Doctor Plus');--> statement-breakpoint
INSERT INTO `clients` (`name`,`company`,`phone`,`email`,`service`,`status`,`created_at`,`workspace_id`)
SELECT 'Atlas Fitness Club','Atlas Fitness Club','+212 6 10 00 00 05','contact@atlasfitness.ma','Video Production','Active',1783209600,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `clients` WHERE `company`='Atlas Fitness Club');--> statement-breakpoint
INSERT INTO `clients` (`name`,`company`,`phone`,`email`,`service`,`status`,`created_at`,`workspace_id`)
SELECT 'Bellourya','Bellourya','+212 6 10 00 00 06','contact@bellourya.ma','Branding & Design','Active',1783296000,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `clients` WHERE `company`='Bellourya');--> statement-breakpoint
INSERT INTO `clients` (`name`,`company`,`phone`,`email`,`service`,`status`,`created_at`,`workspace_id`)
SELECT 'Electrophone 44','electrophone 44','+212 6 10 00 00 07','contact@electrophone44.ma','Website Development','Completed',1783382400,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `clients` WHERE `company`='electrophone 44');--> statement-breakpoint
INSERT INTO `clients` (`name`,`company`,`phone`,`email`,`service`,`status`,`created_at`,`workspace_id`)
SELECT 'Blue Para','Blue Para','+212 6 10 00 00 08','contact@bluepara.ma','Website Development','Completed',1783468800,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `clients` WHERE `company`='Blue Para');--> statement-breakpoint
INSERT INTO `clients` (`name`,`company`,`phone`,`email`,`service`,`status`,`created_at`,`workspace_id`)
SELECT 'Extrême Nettoyage 19','Extrême Nettoyage 19','+33 6 10 00 00 19','contact@extreme-nettoyage19.fr','Website Development','Completed',1783555200,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `clients` WHERE `company`='Extrême Nettoyage 19');--> statement-breakpoint

INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='Traversa Logistics' LIMIT 1),'traversa',NULL,'2026-08-12','Not Started',0,1000,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='traversa');--> statement-breakpoint
INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='Beauty Lounge Agadir' LIMIT 1),'beauty lounge',(SELECT `id` FROM `users` WHERE `email`='sahar@amanadigital.ma' LIMIT 1),'2026-07-31','In Progress',65,900,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='beauty lounge');--> statement-breakpoint
INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='Atlas Fitness Club' LIMIT 1),'Gym Transformation Reel',(SELECT `id` FROM `users` WHERE `email`='chaimae@amanadigital.ma' LIMIT 1),'2026-07-31','In Progress',50,790,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='Gym Transformation Reel');--> statement-breakpoint
INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='Wild Morocco Adventures' LIMIT 1),'Wild Morocco Website',(SELECT `id` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),'2026-08-14','Waiting For Client',0,850,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='Wild Morocco Website');--> statement-breakpoint
INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='Wild Morocco Adventures' LIMIT 1),'Auto École Website',(SELECT `id` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),'2026-07-27','Waiting For Client',100,600,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='Auto École Website');--> statement-breakpoint
INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='Doctor Plus' LIMIT 1),'Doctor',(SELECT `id` FROM `users` WHERE `email`='anas@amanadigital.ma' LIMIT 1),'2026-08-10','Review',90,1000,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='Doctor');--> statement-breakpoint
INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='Bellourya' LIMIT 1),'Bellourya',(SELECT `id` FROM `users` WHERE `email`='amine@amanadigital.ma' LIMIT 1),'2026-08-11','Review',100,0,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='Bellourya');--> statement-breakpoint
INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='Extrême Nettoyage 19' LIMIT 1),'extreme nettoyage 19',(SELECT `id` FROM `users` WHERE `email`='hibabenjeddi5@gmail.com' LIMIT 1),'2026-07-26','Completed',100,0,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='extreme nettoyage 19');--> statement-breakpoint
INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='electrophone 44' LIMIT 1),'electrophone',(SELECT `id` FROM `users` WHERE `email`='anas@amanadigital.ma' LIMIT 1),'2026-07-25','Completed',100,0,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='electrophone');--> statement-breakpoint
INSERT INTO `projects` (`client_id`,`name`,`assigned_to`,`deadline`,`status`,`progress`,`budget_amount`,`workspace_id`)
SELECT (SELECT `id` FROM `clients` WHERE `company`='Blue Para' LIMIT 1),'blue para',(SELECT `id` FROM `users` WHERE `email`='anas@amanadigital.ma' LIMIT 1),'2026-07-26','Completed',100,1200,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `name`='blue para');--> statement-breakpoint

INSERT INTO `tasks` (`title`,`assigned_to`,`priority`,`deadline`,`status`,`progress`,`estimated_hours`,`created_at`,`workspace_id`)
SELECT 'Design Homepage UI',(SELECT `id` FROM `users` WHERE `email`='hibabenjeddi5@gmail.com' LIMIT 1),'Medium','2026-07-31','Done',100,8,1785196800,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `title`='Design Homepage UI');--> statement-breakpoint
INSERT INTO `tasks` (`title`,`assigned_to`,`priority`,`deadline`,`status`,`progress`,`estimated_hours`,`created_at`,`workspace_id`)
SELECT 'Edit Instagram Reel',(SELECT `id` FROM `users` WHERE `email`='sahar@amanadigital.ma' LIMIT 1),'Medium','2026-07-30','To Do',0,6,1785196800,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `title`='Edit Instagram Reel');--> statement-breakpoint
INSERT INTO `tasks` (`title`,`assigned_to`,`priority`,`deadline`,`status`,`progress`,`estimated_hours`,`created_at`,`workspace_id`)
SELECT 'creation des post instagrame',(SELECT `id` FROM `users` WHERE `email`='chaimae@amanadigital.ma' LIMIT 1),'Medium','2026-08-08','To Do',0,0,1785542400,(SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM `tasks` WHERE `title`='creation des post instagrame');--> statement-breakpoint

INSERT INTO `meetings` (`workspace_id`,`organizer_id`,`title`,`event_type`,`starts_at`,`ends_at`,`created_at`)
SELECT (SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1),(SELECT `id` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),'meeting','Meeting',1785839100,1785842700,1785801600
WHERE NOT EXISTS (SELECT 1 FROM `meetings` WHERE `title`='meeting' AND `starts_at`=1785839100);--> statement-breakpoint
INSERT INTO `meetings` (`workspace_id`,`organizer_id`,`title`,`event_type`,`starts_at`,`ends_at`,`created_at`)
SELECT (SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1),(SELECT `id` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),'meeting','Meeting',1785927840,1785931440,1785801600
WHERE NOT EXISTS (SELECT 1 FROM `meetings` WHERE `title`='meeting' AND `starts_at`=1785927840);--> statement-breakpoint
INSERT INTO `meetings` (`workspace_id`,`organizer_id`,`title`,`event_type`,`starts_at`,`ends_at`,`created_at`)
SELECT (SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1),(SELECT `id` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),'meeting','Meeting',1786014000,1786017600,1785801600
WHERE NOT EXISTS (SELECT 1 FROM `meetings` WHERE `title`='meeting' AND `starts_at`=1786014000);--> statement-breakpoint
INSERT INTO `meetings` (`workspace_id`,`organizer_id`,`title`,`event_type`,`starts_at`,`ends_at`,`created_at`)
SELECT (SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1),(SELECT `id` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),'meeting','Call',1786027620,1786031220,1785801600
WHERE NOT EXISTS (SELECT 1 FROM `meetings` WHERE `title`='meeting' AND `starts_at`=1786027620);--> statement-breakpoint
INSERT INTO `meetings` (`workspace_id`,`organizer_id`,`title`,`event_type`,`starts_at`,`ends_at`,`created_at`)
SELECT (SELECT `id` FROM `workspaces` ORDER BY `id` LIMIT 1),(SELECT `id` FROM `users` WHERE `email`='admin@amanadigital.ma' LIMIT 1),'team event','Team Event',1786101780,1786105380,1785801600
WHERE NOT EXISTS (SELECT 1 FROM `meetings` WHERE `title`='team event' AND `starts_at`=1786101780);
