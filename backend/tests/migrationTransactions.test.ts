import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { pool } from "../src/database/database.js";

import {
    verifyMigrationDatabase
} from "../src/database/migrationPlanner.js";

// ========================================
// CONFIGURATION
// ========================================

const EXPECTED_DATABASE = "crowdgate_test_db";

// ========================================
// DATABASE SAFETY
// ========================================

async function verifyTestDatabase(): Promise<void> {

    assert.equal(
        process.env.NODE_ENV,
        "test",
        "Tests must use NODE_ENV=test"
    );

    const result = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        result.rows[0]?.database_name,
        EXPECTED_DATABASE
    );
}

// ========================================
// TEST SUITE
// ========================================

test(
    "CrowdGate Migration Transaction Tests",
    async (t) => {

        await verifyTestDatabase();

        // ====================================
        // TEST 1: DATABASE IDENTITY
        // ====================================

        await t.test(
            "Migration database identity is verified",
            async () => {

                const client = await pool.connect();

                try {

                    await assert.doesNotReject(
                        verifyMigrationDatabase(client)
                    );

                } finally {

                    client.release();
                }
            }
        );

        // ====================================
        // TEST 2: SUCCESSFUL TRANSACTION
        // ====================================

        await t.test(
            "Migration SQL executes inside transaction",
            async () => {

                const client = await pool.connect();

                const suffix = randomUUID()
                    .replace(/-/g, "")
                    .slice(0, 16);

                const tableName =
                    `cg_migration_test_${suffix}`;

                let transactionStarted = false;

                try {

                    await client.query("BEGIN");

                    transactionStarted = true;

                    await client.query(
                        `
                        CREATE TABLE public.${tableName} (
                            id INTEGER PRIMARY KEY
                        )
                        `
                    );

                    const result =
                        await client.query<{
                            exists: boolean;
                        }>(
                            `
                            SELECT
                                to_regclass($1)
                                    IS NOT NULL AS exists
                            `,
                            [`public.${tableName}`]
                        );

                    assert.equal(
                        result.rows[0]?.exists,
                        true
                    );

                } finally {

                    if (transactionStarted) {
                        await client.query("ROLLBACK");
                    }

                    client.release();
                }

                const after = await pool.query<{
                    exists: boolean;
                }>(
                    `
                    SELECT
                        to_regclass($1)
                            IS NOT NULL AS exists
                    `,
                    [`public.${tableName}`]
                );

                assert.equal(
                    after.rows[0]?.exists,
                    false
                );
            }
        );

        // ====================================
        // TEST 3: ATOMIC HISTORY INSERT
        // ====================================

        await t.test(
            "Migration history participates in transaction",
            async () => {

                const client = await pool.connect();

                const filename =
                    `999_test_${randomUUID()
                        .replace(/-/g, "")}.sql`;

                const checksum = "a".repeat(64);

                let transactionStarted = false;

                try {

                    await client.query("BEGIN");

                    transactionStarted = true;

                    await client.query(
                        `
                        INSERT INTO public.schema_migrations (
                            filename,
                            checksum,
                            status
                        )
                        VALUES ($1, $2, 'APPLIED')
                        `,
                        [filename, checksum]
                    );

                    const inside =
                        await client.query<{
                            count: string;
                        }>(
                            `
                            SELECT COUNT(*)::TEXT AS count
                            FROM public.schema_migrations
                            WHERE filename = $1
                            `,
                            [filename]
                        );

                    assert.equal(
                        inside.rows[0]?.count,
                        "1"
                    );

                } finally {

                    if (transactionStarted) {
                        await client.query("ROLLBACK");
                    }

                    client.release();
                }

                const outside = await pool.query<{
                    count: string;
                }>(
                    `
                    SELECT COUNT(*)::TEXT AS count
                    FROM public.schema_migrations
                    WHERE filename = $1
                    `,
                    [filename]
                );

                assert.equal(
                    outside.rows[0]?.count,
                    "0"
                );
            }
        );

        // ====================================
        // TEST 4: FAILED SQL ROLLBACK
        // ====================================

        await t.test(
            "Failed migration SQL rolls back schema changes",
            async () => {

                const client = await pool.connect();

                const suffix = randomUUID()
                    .replace(/-/g, "")
                    .slice(0, 16);

                const tableName =
                    `cg_failed_migration_${suffix}`;

                let transactionStarted = false;

                try {

                    await client.query("BEGIN");

                    transactionStarted = true;

                    await client.query(
                        `
                        CREATE TABLE public.${tableName} (
                            id INTEGER PRIMARY KEY
                        )
                        `
                    );

                    await assert.rejects(
                        client.query(
                            `
                            INSERT INTO public.${tableName}
                                (nonexistent_column)
                            VALUES (1)
                            `
                        )
                    );

                } finally {

                    if (transactionStarted) {
                        await client.query("ROLLBACK");
                    }

                    client.release();
                }

                const result = await pool.query<{
                    exists: boolean;
                }>(
                    `
                    SELECT
                        to_regclass($1)
                            IS NOT NULL AS exists
                    `,
                    [`public.${tableName}`]
                );

                assert.equal(
                    result.rows[0]?.exists,
                    false
                );
            }
        );

        // ====================================
        // TEST 5: FAILED HISTORY TRANSACTION
        // ====================================

        await t.test(
            "Failed transaction does not persist migration history",
            async () => {

                const client = await pool.connect();

                const filename =
                    `999_failed_${randomUUID()
                        .replace(/-/g, "")}.sql`;

                let transactionStarted = false;

                try {

                    await client.query("BEGIN");

                    transactionStarted = true;

                    await client.query(
                        `
                        INSERT INTO public.schema_migrations (
                            filename,
                            checksum,
                            status
                        )
                        VALUES ($1, $2, 'APPLIED')
                        `,
                        [
                            filename,
                            "b".repeat(64)
                        ]
                    );

                    // Simulate a migration failure.

                    await assert.rejects(
                        client.query(
                            "SELECT 1 / 0"
                        )
                    );

                } finally {

                    if (transactionStarted) {
                        await client.query("ROLLBACK");
                    }

                    client.release();
                }

                const result = await pool.query<{
                    count: string;
                }>(
                    `
                    SELECT COUNT(*)::TEXT AS count
                    FROM public.schema_migrations
                    WHERE filename = $1
                    `,
                    [filename]
                );

                assert.equal(
                    result.rows[0]?.count,
                    "0"
                );
            }
        );

        // ====================================
        // TEST 6: EXISTING HISTORY PRESERVED
        // ====================================

        await t.test(
            "Existing migration history remains intact",
            async () => {

                const result = await pool.query<{
                    filename: string;
                    status: string;
                }>(
                    `
                    SELECT filename, status
                    FROM public.schema_migrations
                    WHERE filename IN (
                        '001_initial_schema.sql',
                        '002_ticket_encryption.sql',
                        '003_scan_audit_logging.sql',
                        '004_performance_indexes.sql'
                    )
                    ORDER BY filename
                    `
                );

                assert.equal(
                    result.rows.length,
                    4
                );

                const statuses = new Map(
                    result.rows.map(
                        (row) => [
                            row.filename,
                            row.status
                        ]
                    )
                );

                assert.equal(
                    statuses.get(
                        "001_initial_schema.sql"
                    ),
                    "BASELINED"
                );

                assert.equal(
                    statuses.get(
                        "002_ticket_encryption.sql"
                    ),
                    "BASELINED"
                );

                assert.equal(
                    statuses.get(
                        "003_scan_audit_logging.sql"
                    ),
                    "SUPERSEDED"
                );

                assert.equal(
                    statuses.get(
                        "004_performance_indexes.sql"
                    ),
                    "BASELINED"
                );
            }
        );

    }
);