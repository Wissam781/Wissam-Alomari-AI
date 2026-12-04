-- Enforce a single owner account at the database level.
-- This closes the race where two simultaneous bootstrap requests could both
-- observe no owner before either update commits.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_single_owner
ON users(role)
WHERE role = 'owner';
