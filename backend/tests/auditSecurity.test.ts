import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { pool } from "../src/database/database.js";

const BASE_URL = "http://localhost:3000";
const TEST_DATABASE = "crowdgate_test_db";

interface TestUser {
    id: string;
    token: string;
}

interface ApiResponse {
    success: boolean;
    decision?: string;
    code?: string;

    event?: {
        id: string;
    };

    gate?: {
        id: string;
    };

    category?: {
        id: string;
    };

    ticket?: {
        id: string;
    };
}

interface AuditRecord {
    id: string;
    ticket_id: string | null;
    event_id: string;
    gate_id: string;
    staff_id: string;
    result: string;
    failure_reason: string | null;
    scanned_at: Date;
}

// ========================================
// DATABASE SAFETY
// ========================================

async function assertTestDatabase(): Promise<void> {

    const result = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        result.rows[0]?.database_name,
        TEST_DATABASE,
        "STOP: Direct database is not test DB"
    );

    const response = await fetch(
        `${BASE_URL}/api/test/database`
    );

    assert.equal(response.status, 200);

    const data = await response.json() as {
        database: string;
    };

    assert.equal(
        data.database,
        TEST_DATABASE,
        "STOP: API is not using test DB"
    );
}

// ========================================
// HTTP HELPER
// ========================================

async function apiRequest(
    path: string,
    method: "GET" | "POST" | "PATCH",
    token?: string,
    body?: object
): Promise<Response> {

    return fetch(`${BASE_URL}${path}`, {
        method,

        headers: {
            ...(token
                ? {
                    Authorization: `Bearer ${token}`
                }
                : {}),

            ...(body !== undefined
                ? {
                    "Content-Type": "application/json"
                }
                : {})
        },

        ...(body !== undefined
            ? {
                body: JSON.stringify(body)
            }
            : {})
    });
}

// ========================================
// CREATE TEST USER
// ========================================

async function createTestUser(
    role: "ORGANIZER" | "STAFF" | "ATTENDEE"
): Promise<TestUser> {

    await assertTestDatabase();

    const email =
        `audit-security-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registration = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `Audit Security ${role}`,
            email,
            password
        }
    );

    assert.equal(registration.status, 201);

    await assertTestDatabase();

    const update = await pool.query<{
        id: string;
    }>(
        `
        UPDATE users
        SET role = $1
        WHERE email = $2
          AND role = 'ATTENDEE'
        RETURNING id
        `,
        [role, email]
    );

    const userId = update.rows[0]?.id;

    assert.ok(userId);

    const login = await apiRequest(
        "/api/auth/login",
        "POST",
        undefined,
        {
            email,
            password
        }
    );

    assert.equal(login.status, 200);

    const loginData = await login.json() as {
        accessToken: string;
    };

    assert.ok(loginData.accessToken);

    return {
        id: String(userId),
        token: loginData.accessToken
    };
}

// ========================================
// MAIN TEST SUITE
// ========================================

test(
    "CrowdGate Audit Security Tests",
    async (t) => {

        await assertTestDatabase();

        const organizer =
            await createTestUser("ORGANIZER");

        const assignedStaff =
            await createTestUser("STAFF");

        const unassignedStaff =
            await createTestUser("STAFF");

        const attendee =
            await createTestUser("ATTENDEE");

        // ====================================
        // CREATE FUTURE TEST EVENT
        // ====================================

        const start = new Date(
            Date.now() + 30 * 24 * 60 * 60 * 1000
        );

        const end = new Date(
            start.getTime() + 4 * 60 * 60 * 1000
        );

        const eventResponse = await apiRequest(
            "/api/events",
            "POST",
            organizer.token,
            {
                title:
                    `Audit Security ${randomUUID().slice(0, 8)}`,
                description:
                    "Automated unauthorized scan audit tests",
                venue: "Mumbai Test Venue",
                startsAt: start.toISOString(),
                endsAt: end.toISOString(),
                capacity: 100
            }
        );

        const eventData =
            await eventResponse.json() as ApiResponse;

        assert.equal(
            eventResponse.status,
            201,
            JSON.stringify(eventData)
        );

        assert.ok(eventData.event?.id);

        const eventId = String(eventData.event.id);

        // ====================================
        // CREATE GATE
        // ====================================

        const gateResponse = await apiRequest(
            `/api/events/${eventId}/gates`,
            "POST",
            organizer.token,
            {
                name: "Main Entrance"
            }
        );

        const gateData =
            await gateResponse.json() as ApiResponse;

        assert.equal(gateResponse.status, 201);
        assert.ok(gateData.gate?.id);

        const gateId = String(gateData.gate.id);

        // ====================================
        // CREATE CATEGORY
        // ====================================

        const categoryResponse = await apiRequest(
            `/api/events/${eventId}/ticket-categories`,
            "POST",
            organizer.token,
            {
                name: "General Admission",
                quota: 10
            }
        );

        const categoryData =
            await categoryResponse.json() as ApiResponse;

        assert.equal(categoryResponse.status, 201);
        assert.ok(categoryData.category?.id);

        const categoryId =
            String(categoryData.category.id);

        // ====================================
        // CREATE GATE PERMISSION
        // ====================================

        const permissionResponse = await apiRequest(
            `/api/events/${eventId}/gate-permissions`,
            "POST",
            organizer.token,
            {
                categoryId,
                gateId
            }
        );

        assert.equal(permissionResponse.status, 201);

        // ====================================
        // ASSIGN ONE STAFF MEMBER
        // ====================================

        const assignmentResponse = await apiRequest(
            `/api/events/${eventId}/staff-assignments`,
            "POST",
            organizer.token,
            {
                staffId: assignedStaff.id,
                gateId
            }
        );

        assert.equal(assignmentResponse.status, 201);

        // ====================================
        // PUBLISH EVENT
        // ====================================

        const publishResponse = await apiRequest(
            `/api/events/${eventId}/publish`,
            "PATCH",
            organizer.token
        );

        assert.equal(publishResponse.status, 200);

        // ====================================
        // ISSUE TEST TICKET
        // ====================================

        const issueResponse = await apiRequest(
            `/api/events/${eventId}/tickets`,
            "POST",
            organizer.token,
            {
                attendeeId: attendee.id,
                categoryId
            }
        );

        const issueData =
            await issueResponse.json() as ApiResponse;

        assert.equal(issueResponse.status, 201);
        assert.ok(issueData.ticket?.id);

        const ticketId = String(issueData.ticket.id);

        // ====================================
        // OPEN EVENT IN TEST DATABASE
        // ====================================

        await assertTestDatabase();

        const updated = await pool.query(
            `
            UPDATE events
            SET
                starts_at = NOW() - INTERVAL '1 hour',
                ends_at = NOW() + INTERVAL '3 hours'
            WHERE id = $1
              AND organizer_id = $2
              AND status = 'PUBLISHED'
            RETURNING id
            `,
            [eventId, organizer.id]
        );

        assert.equal(updated.rowCount, 1);

        // ====================================
        // SCAN HELPER
        // ====================================

        async function scan(
            staffToken: string,
            targetGateId: string
        ): Promise<ApiResponse> {

            const response = await apiRequest(
                "/api/tickets/verify",
                "POST",
                staffToken,
                {
                    token: "f".repeat(64),
                    gateId: targetGateId
                }
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(
                response.status,
                200,
                JSON.stringify(data)
            );

            return data;
        }

        // ====================================
        // QUERY AUDIT LOGS
        // ====================================

        async function getAuditLogs(
            result: string
        ): Promise<AuditRecord[]> {

            const query = await pool.query<AuditRecord>(
                `
                SELECT
                    id,
                    ticket_id,
                    event_id,
                    gate_id,
                    staff_id,
                    result,
                    failure_reason,
                    scanned_at

                FROM scan_logs

                WHERE event_id = $1
                  AND result = $2

                ORDER BY id ASC
                `,
                [eventId, result]
            );

            return query.rows;
        }

        // ====================================
        // TEST 1
        // ====================================

        await t.test(
            "Assigned staff scanning unknown QR is denied",
            async () => {

                const result = await scan(
                    assignedStaff.token,
                    gateId
                );

                assert.equal(
                    result.decision,
                    "DENIED"
                );

                assert.equal(
                    result.code,
                    "INVALID_TICKET"
                );
            }
        );

        // ====================================
        // TEST 2
        // ====================================

        await t.test(
            "Invalid QR scan creates audit record",
            async () => {

                const logs = await getAuditLogs(
                    "INVALID"
                );

                assert.equal(logs.length, 1);

                assert.equal(
                    logs[0].failure_reason,
                    "INVALID_TICKET"
                );
            }
        );

        // ====================================
        // TEST 3
        // ====================================

        await t.test(
            "Unassigned staff is denied",
            async () => {

                const result = await scan(
                    unassignedStaff.token,
                    gateId
                );

                assert.equal(
                    result.decision,
                    "DENIED"
                );

                assert.equal(
                    result.code,
                    "GATE_NOT_AUTHORIZED"
                );
            }
        );

        // ====================================
        // TEST 4
        // ====================================

        await t.test(
            "Unassigned scan creates UNAUTHORIZED audit",
            async () => {

                const logs = await getAuditLogs(
                    "UNAUTHORIZED"
                );

                assert.equal(logs.length, 1);

                assert.equal(
                    logs[0].failure_reason,
                    "GATE_NOT_AUTHORIZED"
                );
            }
        );

        // ====================================
        // TEST 5
        // ====================================

        await t.test(
            "Unauthorized audit preserves correct references",
            async () => {

                const logs = await getAuditLogs(
                    "UNAUTHORIZED"
                );

                assert.equal(
                    String(logs[0].event_id),
                    eventId
                );

                assert.equal(
                    String(logs[0].gate_id),
                    gateId
                );

                assert.equal(
                    String(logs[0].staff_id),
                    unassignedStaff.id
                );

                assert.ok(logs[0].scanned_at);
            }
        );

        // ====================================
        // TEST 6
        // ====================================

        await t.test(
            "Unauthorized audit does not associate a ticket",
            async () => {

                const logs = await getAuditLogs(
                    "UNAUTHORIZED"
                );

                assert.equal(
                    logs[0].ticket_id,
                    null
                );
            }
        );

        // ====================================
        // TEST 7
        // ====================================

        await t.test(
            "Inactive gate rejects assigned staff",
            async () => {

                await assertTestDatabase();

                try {

                    const disable = await pool.query(
                        `
                        UPDATE gates
                        SET is_active = FALSE
                        WHERE id = $1
                          AND event_id = $2
                        RETURNING id
                        `,
                        [gateId, eventId]
                    );

                    assert.equal(disable.rowCount, 1);

                    const result = await scan(
                        assignedStaff.token,
                        gateId
                    );

                    assert.equal(
                        result.decision,
                        "DENIED"
                    );

                    assert.equal(
                        result.code,
                        "GATE_NOT_AUTHORIZED"
                    );

                } finally {

                    await pool.query(
                        `
                        UPDATE gates
                        SET is_active = TRUE
                        WHERE id = $1
                          AND event_id = $2
                        `,
                        [gateId, eventId]
                    );
                }
            }
        );

        // ====================================
        // TEST 8
        // ====================================

        await t.test(
            "Inactive gate creates UNAUTHORIZED audit",
            async () => {

                const logs = await getAuditLogs(
                    "UNAUTHORIZED"
                );

                assert.equal(
                    logs.length,
                    2
                );

                assert.ok(
                    logs.some(
                        (log) =>
                            String(log.staff_id) ===
                            assignedStaff.id
                    )
                );
            }
        );

        // ====================================
        // TEST 9
        // ====================================

        await t.test(
            "Nonexistent gate is denied safely",
            async () => {

                const result = await scan(
                    assignedStaff.token,
                    "9223372036854775807"
                );

                assert.equal(
                    result.decision,
                    "DENIED"
                );

                assert.equal(
                    result.code,
                    "GATE_NOT_AUTHORIZED"
                );
            }
        );

        // ====================================
        // TEST 10
        // ====================================

        await t.test(
            "Unauthorized attempts do not redeem tickets",
            async () => {

                const result = await pool.query<{
                    status: string;
                }>(
                    `
                    SELECT status
                    FROM tickets
                    WHERE id = $1
                      AND event_id = $2
                    `,
                    [ticketId, eventId]
                );

                assert.equal(
                    result.rows[0]?.status,
                    "ACTIVE"
                );
            }
        );

    }
);