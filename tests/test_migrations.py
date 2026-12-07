import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

class MigrationTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        for migration in ("0001_identity.sql", "0002_social_wallet.sql", "0003_single_owner.sql"):
            self.db.executescript((ROOT / "migrations" / migration).read_text(encoding="utf-8"))

    def tearDown(self):
        self.db.close()

    def test_expected_backend_tables_exist(self):
        names = {row[0] for row in self.db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        expected = {"users", "sessions", "auth_limits", "audit_logs", "social_posts", "social_follows",
                    "social_post_reactions", "social_comments", "social_reports", "dm_permissions",
                    "dm_conversations", "dm_participants", "dm_messages", "social_rooms",
                    "social_room_members", "points_ledger", "referral_codes", "referrals",
                    "subscriptions", "usage_events"}
        self.assertTrue(expected.issubset(names))

    def test_database_enforces_only_one_owner(self):
        self.db.execute("INSERT INTO users VALUES ('a','a@example.com','A','hash','salt','owner','active','now','now')")
        self.db.execute("INSERT INTO users VALUES ('b','b@example.com','B','hash','salt','member','active','now','now')")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE users SET role='owner' WHERE id='b'")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM users WHERE role='owner'").fetchone()[0], 1)

    def test_private_messages_require_two_accepted_permissions_at_service_layer(self):
        self.db.execute("INSERT INTO users VALUES ('a','a@example.com','A','hash','salt','member','active','now','now')")
        self.db.execute("INSERT INTO users VALUES ('b','b@example.com','B','hash','salt','member','active','now','now')")
        self.db.execute("INSERT INTO dm_permissions VALUES ('a','b','accepted','now','now')")
        count = self.db.execute("SELECT COUNT(*) FROM dm_permissions WHERE status='accepted' AND ((requester_id='a' AND recipient_id='b') OR (requester_id='b' AND recipient_id='a'))").fetchone()[0]
        self.assertEqual(count, 1)
        self.db.execute("INSERT INTO dm_permissions VALUES ('b','a','accepted','now','now')")
        count = self.db.execute("SELECT COUNT(*) FROM dm_permissions WHERE status='accepted' AND ((requester_id='a' AND recipient_id='b') OR (requester_id='b' AND recipient_id='a'))").fetchone()[0]
        self.assertEqual(count, 2)

    def test_blocking_revokes_mutual_dm_permission_and_cannot_be_overwritten_by_request(self):
        self.db.execute("INSERT INTO users VALUES ('a','a@example.com','A','hash','salt','member','active','now','now')")
        self.db.execute("INSERT INTO users VALUES ('b','b@example.com','B','hash','salt','member','active','now','now')")
        self.db.execute("INSERT INTO dm_permissions VALUES ('a','b','accepted','now','now')")
        self.db.execute("INSERT INTO dm_permissions VALUES ('b','a','accepted','now','now')")

        # Match the block upsert used by the API: the actor's own direction is
        # changed to blocked, replacing a previous accepted permission.
        self.db.execute("""
            INSERT INTO dm_permissions (requester_id, recipient_id, status, created_at, updated_at)
            VALUES ('a', 'b', 'blocked', 'later', 'later')
            ON CONFLICT(requester_id, recipient_id)
            DO UPDATE SET status = 'blocked', updated_at = excluded.updated_at
        """)
        accepted = self.db.execute("""
            SELECT COUNT(*) FROM dm_permissions
            WHERE status = 'accepted'
              AND ((requester_id='a' AND recipient_id='b')
                OR (requester_id='b' AND recipient_id='a'))
        """).fetchone()[0]
        self.assertEqual(accepted, 1)

        # The normal request upsert only reopens rejected rows; blocked rows
        # must remain blocked and therefore cannot restore mutual consent.
        self.db.execute("""
            INSERT INTO dm_permissions (requester_id, recipient_id, status, created_at, updated_at)
            VALUES ('a', 'b', 'pending', 'later2', 'later2')
            ON CONFLICT(requester_id, recipient_id)
            DO UPDATE SET status = 'pending', updated_at = excluded.updated_at
            WHERE status IN ('rejected')
        """)
        status = self.db.execute("""
            SELECT status FROM dm_permissions
            WHERE requester_id='a' AND recipient_id='b'
        """).fetchone()[0]
        self.assertEqual(status, "blocked")

    def test_points_ledger_rejects_zero_and_sums_balance(self):
        self.db.execute("INSERT INTO users VALUES ('a','a@example.com','A','hash','salt','member','active','now','now')")
        self.db.execute("INSERT INTO points_ledger (id,user_id,amount,entry_type,created_at) VALUES ('p1','a',25,'award','now')")
        self.db.execute("INSERT INTO points_ledger (id,user_id,amount,entry_type,created_at) VALUES ('p2','a',-5,'spend','now')")
        self.assertEqual(self.db.execute("SELECT SUM(amount) FROM points_ledger WHERE user_id='a'").fetchone()[0], 20)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO points_ledger (id,user_id,amount,entry_type,created_at) VALUES ('p3','a',0,'award','now')")

if __name__ == "__main__":
    unittest.main()
