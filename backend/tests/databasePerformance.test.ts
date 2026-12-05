import test from "node:test";
import assert from "node:assert/strict";

import { pool } from "../src/database/database.js";

const TEST_DATABASE = "crowdgate_test_db";

const REQUIRED_INDEXES = [
    "idx_events_organizer_created",
    "idx_tickets_attendee_issued",
    "idx_tickets_event_category",
    "idx_scan_logs_event_scanned",
    "idx_staff_active_gate"
];

async function assertTestDatabase() {

    const result = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        result.rows[0]?.database_name,
        TEST_DATABASE
    );

    const response = await fetch(
        "http://localhost:3000/api/test/database"
    );

    assert.equal(response.status, 200);

    const data = await response.json() as {
        database: string;
    };

    assert.equal(
        data.database,
        TEST_DATABASE
    );
}

test(
    "CrowdGate Database Performance Tests",
    async (t) => {

        await assertTestDatabase();

        // ====================================
        // TEST 1: REQUIRED INDEXES
        // ====================================

        await t.test(
            "All performance indexes exist",
            async () => {

                const result = await pool.query<{
                    indexname: string;
                }>(
                    `
                    SELECT indexname
                    FROM pg_indexes
                    WHERE schemaname = 'public'
                    `
                );

                const existing = new Set(
                    result.rows.map(
                        (row) => row.indexname
                    )
                );

                for (const index of REQUIRED_INDEXES) {
                    assert.ok(
                        existing.has(index),
                        `Missing index: ${index}`
                    );
                }
            }
        );

        // ====================================
        // TEST 2: QR TOKEN UNIQUE INDEX
        // ====================================

        await t.test(
            "QR token unique index exists",
            async () => {

                const result = await pool.query<{
                    indexname: string;
                }>(
                    `
                    SELECT indexname
                    FROM pg_indexes
                    WHERE schemaname = 'public'
                      AND tablename = 'tickets'
                      AND indexname = 'tickets_token_hash_key'
                    `
                );

                assert.equal(result.rows.length, 1);
            }
        );

        // ====================================
        // TEST 3: ATTENDEE TICKET INDEX
        // ====================================

        await t.test(
            "Attendee ticket retrieval index exists",
            async () => {

                const result = await pool.query(
                    `
                    SELECT indexname
                    FROM pg_indexes
                    WHERE indexname =
                        'idx_tickets_attendee_issued'
                    `
                );

                assert.equal(result.rows.length, 1);
            }
        );

        // ====================================
        // TEST 4: QUOTA INDEX
        // ====================================

        await t.test(
            "Ticket quota counting index exists",
            async () => {

                const result = await pool.query(
                    `
                    SELECT indexname
                    FROM pg_indexes
                    WHERE indexname =
                        'idx_tickets_event_category'
                    `
                );

                assert.equal(result.rows.length, 1);
            }
        );

        // ====================================
        // TEST 5: AUDIT INDEX
        // ====================================

        await t.test(
            "Audit history index exists",
            async () => {

                const result = await pool.query(
                    `
                    SELECT indexname
                    FROM pg_indexes
                    WHERE indexname =
                        'idx_scan_logs_event_scanned'
                    `
                );

                assert.equal(result.rows.length, 1);
            }
        );

        // ====================================
        // TEST 6: STAFF INDEX
        // ====================================

        await t.test(
            "Active staff assignment index exists",
            async () => {

                const result = await pool.query(
                    `
                    SELECT indexname
                    FROM pg_indexes
                    WHERE indexname =
                        'idx_staff_active_gate'
                    `
                );

                assert.equal(result.rows.length, 1);
            }
        );

        // ====================================
        // TEST 7: ORGANIZER INDEX
        // ====================================

        await t.test(
            "Organizer event listing index exists",
            async () => {

                const result = await pool.query(
                    `
                    SELECT indexname
                    FROM pg_indexes
                    WHERE indexname =
                        'idx_events_organizer_created'
                    `
                );

                assert.equal(result.rows.length, 1);
            }
        );

    }
);