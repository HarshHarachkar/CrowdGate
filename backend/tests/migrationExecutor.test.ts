import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import {
    validateMigrationSql,
    verifyMigrationContent
} from "../src/database/migrationExecutor.js";

// ========================================
// CROWDGATE MIGRATION EXECUTOR TESTS
// ========================================

test("CrowdGate Migration Executor Tests", async (t) => {

    // ====================================
    // TEST 1: VALID FUTURE MIGRATION
    // ====================================

    await t.test(
        "Valid future migration is accepted",
        () => {
            assert.doesNotThrow(() => {
                validateMigrationSql(
                    "005_example.sql",
                    "CREATE TABLE example (id BIGINT);"
                );
            });
        }
    );

    // ====================================
    // TEST 2: BLOCK LEGACY MIGRATION 001
    // ====================================

    await t.test(
        "Migration 001 cannot execute again",
        () => {
            assert.throws(
                () => validateMigrationSql(
                    "001_initial_schema.sql",
                    "CREATE TABLE users (id BIGINT);"
                ),
                /Legacy migration execution prohibited/
            );
        }
    );

    // ====================================
    // TEST 3: BLOCK LEGACY MIGRATION 002
    // ====================================

    await t.test(
        "Migration 002 cannot execute again",
        () => {
            assert.throws(
                () => validateMigrationSql(
                    "002_ticket_encryption.sql",
                    "ALTER TABLE tickets ADD COLUMN example TEXT;"
                ),
                /Legacy migration execution prohibited/
            );
        }
    );

    // ====================================
    // TEST 4: BLOCK LEGACY MIGRATION 003
    // ====================================

    await t.test(
        "Migration 003 cannot execute",
        () => {
            assert.throws(
                () => validateMigrationSql(
                    "003_scan_audit_logging.sql",
                    "ALTER TABLE scan_logs ADD COLUMN reason TEXT;"
                ),
                /Legacy migration execution prohibited/
            );
        }
    );

    // ====================================
    // TEST 5: BLOCK LEGACY MIGRATION 004
    // ====================================

    await t.test(
        "Migration 004 cannot execute again",
        () => {
            assert.throws(
                () => validateMigrationSql(
                    "004_performance_indexes.sql",
                    "CREATE INDEX example_idx ON events(id);"
                ),
                /Legacy migration execution prohibited/
            );
        }
    );

    // ====================================
    // TEST 6: REJECT EMPTY MIGRATION
    // ====================================

    await t.test(
        "Empty migration SQL is rejected",
        () => {
            assert.throws(
                () => validateMigrationSql(
                    "005_empty.sql",
                    "   "
                ),
                /Empty migration file/
            );
        }
    );

    // ====================================
    // TEST 7: REJECT INVALID FILENAME
    // ====================================

    await t.test(
        "Invalid migration filename is rejected",
        () => {
            assert.throws(
                () => validateMigrationSql(
                    "dangerous.sql",
                    "DROP TABLE users;"
                ),
                /Invalid migration filename/
            );
        }
    );

    // ====================================
    // TEST 8: REJECT BEGIN
    // ====================================

    await t.test(
        "Explicit transaction BEGIN is rejected",
        () => {
            assert.throws(
                () => validateMigrationSql(
                    "005_transaction.sql",
                    "BEGIN;\nCREATE TABLE example(id INT);"
                ),
                /transaction control statements/
            );
        }
    );

    // ====================================
    // TEST 9: REJECT COMMIT
    // ====================================

    await t.test(
        "Explicit transaction COMMIT is rejected",
        () => {
            assert.throws(
                () => validateMigrationSql(
                    "005_transaction.sql",
                    "CREATE TABLE example(id INT);\nCOMMIT;"
                ),
                /transaction control statements/
            );
        }
    );

    // ====================================
    // TEST 10: REJECT ROLLBACK
    // ====================================

    await t.test(
        "Explicit transaction ROLLBACK is rejected",
        () => {
            assert.throws(
                () => validateMigrationSql(
                    "005_transaction.sql",
                    "ROLLBACK;"
                ),
                /transaction control statements/
            );
        }
    );

    // ====================================
    // TEST 11: VALID CHECKSUM VERIFICATION
    // ====================================

    await t.test(
        "Valid migration content passes checksum verification",
        () => {

            const filename = "005_verified.sql";

            const content = Buffer.from(
                "CREATE TABLE example (id BIGINT);",
                "utf8"
            );

            const checksum = createHash("sha256")
                .update(content)
                .digest("hex");

            const sql = verifyMigrationContent(
                filename,
                content,
                checksum
            );

            assert.equal(
                sql,
                "CREATE TABLE example (id BIGINT);"
            );
        }
    );

    // ====================================
    // TEST 12: REJECT MODIFIED MIGRATION
    // ====================================

    await t.test(
        "Modified migration content is rejected",
        () => {

            const original = Buffer.from(
                "CREATE TABLE example (id BIGINT);"
            );

            const modified = Buffer.from(
                "DROP TABLE example;"
            );

            const originalChecksum = createHash("sha256")
                .update(original)
                .digest("hex");

            assert.throws(
                () => verifyMigrationContent(
                    "005_verified.sql",
                    modified,
                    originalChecksum
                ),
                /MIGRATION CONTENT CHANGED/
            );
        }
    );

    // ====================================
    // TEST 13: HANDLE UTF-8 BOM
    // ====================================

    await t.test(
        "UTF-8 BOM is removed after checksum verification",
        () => {

            const content = Buffer.from(
                "\uFEFFCREATE TABLE example (id BIGINT);",
                "utf8"
            );

            const checksum = createHash("sha256")
                .update(content)
                .digest("hex");

            const sql = verifyMigrationContent(
                "005_verified.sql",
                content,
                checksum
            );

            assert.equal(
                sql.startsWith("CREATE"),
                true
            );

            assert.equal(
                sql.includes("\uFEFF"),
                false
            );
        }
    );

    // ====================================
    // TEST 14: REJECT SAME-LINE COMMIT
    // ====================================

    await t.test(
        "Transaction command after another statement is rejected",
        () => {

            assert.throws(
                () => validateMigrationSql(
                    "005_same_line.sql",
                    "CREATE TABLE example(id INT); COMMIT;"
                ),
                /transaction control statements/
            );
        }
    );

    // ====================================
    // TEST 15: REJECT SAME-LINE ROLLBACK
    // ====================================

    await t.test(
        "Rollback after same-line SQL is rejected",
        () => {

            assert.throws(
                () => validateMigrationSql(
                    "005_same_line_rollback.sql",
                    "CREATE TABLE example(id INT);ROLLBACK;"
                ),
                /transaction control statements/
            );
        }
    );

});