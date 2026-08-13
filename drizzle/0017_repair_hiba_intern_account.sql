-- Hiba is an intern. Repair both historical Hiba identities so existing
-- production data matches the staff directory and restore the known starter
-- credential for the account used on the login screen.
UPDATE `users`
SET `role` = 'INTERN',
    `department` = 'Web Development Intern',
    `password_hash` = '$2b$12$W4QNrGUafqN3/TSU0mcjA.OkcYg.6Yob2XhzX0Z3kwOlEUE0aeebS'
WHERE lower(trim(`email`)) IN ('hiba@amanadigital.ma', 'hibabenjeddi5@gmail.com');
