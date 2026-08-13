-- A previous seed routine could recreate the canonical Hiba account after an
-- administrator deleted it. Detect that exact historical state and turn the
-- recreated row into a disabled account so Invite Member can reactivate it
-- with the newly supplied password instead of colliding with it.
UPDATE `users`
SET `disabled` = 1
WHERE lower(trim(`email`)) = 'hiba@amanadigital.ma'
  AND EXISTS (
    SELECT 1
    FROM `activity_logs`
    WHERE `entity_type` = 'users'
      AND `action` = 'deleted'
      AND `entity_id` <> `users`.`id`
      AND lower(coalesce(`details`, '')) LIKE '%"name":"hiba"%'
  );
