import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import type { PoolClient } from "pg";

import { pool } from "../src/database/database.js";

// ========================================
// CONFIGURATION
// ========================================

const BASE_URL = "http://localhost:3000";
const TEST_DATABASE = "crowdgate_test_db";

// ========================================
// DATABASE SAFETY
// ========================================

async function assertTestDatabase(): Promise<void> {

    const direct = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        direct.rows[0]?.database_name,
        TEST_DATABASE,
        "STOP: Incorrect PostgreSQL database"
    );

    const response = await fetch(
        `${BASE_URL}/api/test/database`
    );

    assert.equal(
        response.status,
        200,
        "Test API database endpoint unavailable"
    );

    const data = await response.json() as {
        database: string;
    };

    assert.equal(
        data.database,
        TEST_DATABASE,
        "STOP: API server is not using test database"
    );
}

// ========================================
// EXPECT POSTGRESQL CONSTRAINT ERROR
// ========================================

async function expectDatabaseError(
    client: PoolClient,
    query: string,
    values: unknown[],
    expectedCode: string
): Promise<void> {

    await client.query("SAVEPOINT integrity_check");

    let actualError: unknown;

    try {

        await client.query(query, values);

    } catch (error) {

        actualError = error;

    } finally {

        // Restore the transaction after
        // the intentionally invalid query.

        await client.query(
            "ROLLBACK TO SAVEPOINT integrity_check"
        );

        await client.query(
            "RELEASE SAVEPOINT integrity_check"
        );
    }

    assert.ok(
        actualError,
        "Expected PostgreSQL to reject the query"
    );

    const pgError = actualError as {
        code?: string;
    };

    assert.equal(
        pgError.code,
        expectedCode,
        `Expected PostgreSQL error ${expectedCode}`
    );
}

// ========================================
// POSTGRESQL ERROR CODES
// ========================================

// 23514 = CHECK constraint violation
// 23505 = UNIQUE constraint violation
// 23503 = FOREIGN KEY violation

// ========================================
// MAIN TEST SUITE
// ========================================

test(
    "CrowdGate Database Integrity Tests",
    async (t) => {

        await assertTestDatabase();

        const client = await pool.connect();

        let transactionStarted = false;

        try {

            // Verify this exact connection too.

            const dbResult = await client.query<{
                database_name: string;
            }>(
                "SELECT current_database() AS database_name"
            );

            assert.equal(
                dbResult.rows[0]?.database_name,
                TEST_DATABASE
            );

            await client.query("BEGIN");

            transactionStarted = true;

            // ====================================
            // CREATE TEST USERS
            // ====================================

            const organizerResult = await client.query<{
                id: string;
            }>(
                `
                INSERT INTO users (
                    full_name,
                    email,
                    password_hash,
                    role
                )
                VALUES ($1, $2, $3, $4)
                RETURNING id
                `,
                [
                    "Database Test Organizer",
                    `db-organizer-${randomUUID()}@example.com`,
                    "test-only-unused-password-hash",
                    "ORGANIZER"
                ]
            );

            const organizerId =
                organizerResult.rows[0].id;

            const staffResult = await client.query<{
                id: string;
            }>(
                `
                INSERT INTO users (
                    full_name,
                    email,
                    password_hash,
                    role
                )
                VALUES ($1, $2, $3, $4)
                RETURNING id
                `,
                [
                    "Database Test Staff",
                    `db-staff-${randomUUID()}@example.com`,
                    "test-only-unused-password-hash",
                    "STAFF"
                ]
            );

            const staffId = staffResult.rows[0].id;

            const attendeeResult = await client.query<{
                id: string;
            }>(
                `
                INSERT INTO users (
                    full_name,
                    email,
                    password_hash,
                    role
                )
                VALUES ($1, $2, $3, $4)
                RETURNING id
                `,
                [
                    "Database Test Attendee",
                    `db-attendee-${randomUUID()}@example.com`,
                    "test-only-unused-password-hash",
                    "ATTENDEE"
                ]
            );

            const attendeeId =
                attendeeResult.rows[0].id;

            // ====================================
            // CREATE TWO TEST EVENTS
            // ====================================

            async function createEvent(
                title: string
            ): Promise<string> {

                const result = await client.query<{
                    id: string;
                }>(
                    `
                    INSERT INTO events (
                        organizer_id,
                        title,
                        venue,
                        starts_at,
                        ends_at,
                        capacity
                    )
                    VALUES (
                        $1,
                        $2,
                        'Mumbai Test Venue',
                        NOW() + INTERVAL '30 days',
                        NOW() + INTERVAL '31 days',
                        100
                    )
                    RETURNING id
                    `,
                    [organizerId, title]
                );

                return result.rows[0].id;
            }

            const eventId = await createEvent(
                "Database Integrity Event A"
            );

            const otherEventId = await createEvent(
                "Database Integrity Event B"
            );

            // ====================================
            // CREATE TEST GATES
            // ====================================

            async function createGate(
                targetEventId: string,
                name: string
            ): Promise<string> {

                const result = await client.query<{
                    id: string;
                }>(
                    `
                    INSERT INTO gates (
                        event_id,
                        name
                    )
                    VALUES ($1, $2)
                    RETURNING id
                    `,
                    [targetEventId, name]
                );

                return result.rows[0].id;
            }

            const gateId = await createGate(
                eventId,
                "Main Entrance"
            );

            const otherGateId = await createGate(
                otherEventId,
                "Other Entrance"
            );

            // ====================================
            // CREATE TEST CATEGORIES
            // ====================================

            async function createCategory(
                targetEventId: string,
                name: string
            ): Promise<string> {

                const result = await client.query<{
                    id: string;
                }>(
                    `
                    INSERT INTO ticket_categories (
                        event_id,
                        name,
                        quota
                    )
                    VALUES ($1, $2, 50)
                    RETURNING id
                    `,
                    [targetEventId, name]
                );

                return result.rows[0].id;
            }

            const categoryId = await createCategory(
                eventId,
                "General Admission"
            );

            const otherCategoryId = await createCategory(
                otherEventId,
                "Other Category"
            );

            // ====================================
            // TEST 1: INVALID USER ROLE
            // ====================================

            await t.test(
                "Invalid user role is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        INSERT INTO users (
                            full_name,
                            email,
                            password_hash,
                            role
                        )
                        VALUES ($1, $2, $3, $4)
                        `,
                        [
                            "Invalid Role User",
                            `invalid-role-${randomUUID()}@example.com`,
                            "test-hash",
                            "ADMIN"
                        ],
                        "23514"
                    );
                }
            );

            // ====================================
            // TEST 2: INVALID EVENT CAPACITY
            // ====================================

            await t.test(
                "Zero event capacity is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        UPDATE events
                        SET capacity = 0
                        WHERE id = $1
                        `,
                        [eventId],
                        "23514"
                    );
                }
            );

            // ====================================
            // TEST 3: INVALID EVENT DATES
            // ====================================

            await t.test(
                "End time before start is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        UPDATE events
                        SET
                            ends_at = starts_at
                                      - INTERVAL '1 hour'
                        WHERE id = $1
                        `,
                        [eventId],
                        "23514"
                    );
                }
            );

            // ====================================
            // TEST 4: INVALID EVENT STATUS
            // ====================================

            await t.test(
                "Invalid event status is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        UPDATE events
                        SET status = 'UNKNOWN'
                        WHERE id = $1
                        `,
                        [eventId],
                        "23514"
                    );
                }
            );

            // ====================================
            // TEST 5: DUPLICATE GATE NAME
            // ====================================

            await t.test(
                "Duplicate gate name is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        INSERT INTO gates (
                            event_id,
                            name
                        )
                        VALUES ($1, $2)
                        `,
                        [eventId, "Main Entrance"],
                        "23505"
                    );
                }
            );

            // ====================================
            // TEST 6: DUPLICATE CATEGORY
            // ====================================

            await t.test(
                "Duplicate category name is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        INSERT INTO ticket_categories (
                            event_id,
                            name,
                            quota
                        )
                        VALUES ($1, $2, 10)
                        `,
                        [eventId, "General Admission"],
                        "23505"
                    );
                }
            );

            // ====================================
            // TEST 7: NEGATIVE CATEGORY QUOTA
            // ====================================

            await t.test(
                "Negative category quota is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        UPDATE ticket_categories
                        SET quota = -10
                        WHERE id = $1
                        `,
                        [categoryId],
                        "23514"
                    );
                }
            );

            // ====================================
            // TEST 8: CROSS-EVENT PERMISSION
            // ====================================

            await t.test(
                "Cross-event gate permission is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        INSERT INTO ticket_gate_permissions (
                            event_id,
                            category_id,
                            gate_id
                        )
                        VALUES ($1, $2, $3)
                        `,
                        [
                            eventId,
                            otherCategoryId,
                            gateId
                        ],
                        "23503"
                    );
                }
            );

            // ====================================
            // TEST 9: CROSS-EVENT STAFF GATE
            // ====================================

            await t.test(
                "Cross-event staff assignment is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        INSERT INTO staff_assignments (
                            staff_id,
                            event_id,
                            gate_id
                        )
                        VALUES ($1, $2, $3)
                        `,
                        [
                            staffId,
                            eventId,
                            otherGateId
                        ],
                        "23503"
                    );
                }
            );

            // ====================================
            // TEST 10: CROSS-EVENT TICKET CATEGORY
            // ====================================

            await t.test(
                "Ticket cannot reference another event category",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        INSERT INTO tickets (
                            event_id,
                            attendee_id,
                            category_id,
                            token_hash
                        )
                        VALUES ($1, $2, $3, $4)
                        `,
                        [
                            eventId,
                            attendeeId,
                            otherCategoryId,
                            randomUUID().replaceAll("-", "")
                                .padEnd(64, "0")
                        ],
                        "23503"
                    );
                }
            );

            // ====================================
            // TEST 11: INVALID USED TICKET
            // ====================================

            await t.test(
                "USED ticket requires usage details",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        INSERT INTO tickets (
                            event_id,
                            attendee_id,
                            category_id,
                            token_hash,
                            status
                        )
                        VALUES ($1, $2, $3, $4, 'USED')
                        `,
                        [
                            eventId,
                            attendeeId,
                            categoryId,
                            randomUUID().replaceAll("-", "")
                                .padEnd(64, "0")
                        ],
                        "23514"
                    );
                }
            );

            // ====================================
            // TEST 12: INVALID SCAN RESULT
            // ====================================

            await t.test(
                "Invalid scan result is rejected",
                async () => {

                    await expectDatabaseError(
                        client,
                        `
                        INSERT INTO scan_logs (
                            ticket_id,
                            event_id,
                            gate_id,
                            staff_id,
                            result,
                            failure_reason
                        )
                        VALUES (
                            NULL,
                            $1,
                            $2,
                            $3,
                            'UNKNOWN',
                            NULL
                        )
                        `,
                        [
                            eventId,
                            gateId,
                            staffId
                        ],
                        "23514"
                    );
                }
            );

        } finally {

            // ====================================
            // CLEAN UP ALL TEST DATA
            // ====================================

            if (transactionStarted) {

                try {
                    await client.query("ROLLBACK");
                } finally {
                    client.release();
                }

            } else {

                client.release();

            }
        }
    }
);