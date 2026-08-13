# v20 First-login authentication fix

- New users and re-invited users receive a bcrypt-hashed temporary password and `must_change_password = 1`.
- Successful temporary-password login creates a normal session and redirects to the password form.
- Saving a new password clears `must_change_password`.
- Correct credentials are allowed even when previous failed attempts exist; rate limiting applies only to invalid attempts.
- Rate-limit window is 5 minutes, with 8 failures per email and 30 per IP.
- Apply `drizzle/0022_first_login_password_flow.sql` before deploying this version.
