import test from "node:test";
import assert from "node:assert/strict";

import { randomUUID } from "node:crypto";

import { pool } from "../src/database/database.js";

import {
    decryptTicketToken
} from "../src/services/ticketCrypto.service.js";

// ========================================
// CONFIGURATION
// ========================================

const BASE_URL = "http://localhost:3000";

const TEST_DATABASE = "crowdgate_test_db";

type UserRole =
    | "ATTENDEE"
    | "STAFF"
    | "ORGANIZER";

// ========================================
// TYPES
// ========================================

interface TestUser {
    id: string;
    token: string;
}

interface ApiResponse {

    success: boolean;

    decision?: "APPROVED" | "DENIED";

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

    assignment?: {
        id: string;
    };

    ticket?: {
        id: string;
    };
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
        "STOP: Direct database is not test database"
    );

    const response = await fetch(
        `${BASE_URL}/api/test/database`
    );

    assert.equal(
        response.status,
        200,
        "Test database endpoint is unavailable"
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
// API HELPER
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
    role: UserRole
): Promise<TestUser> {

    await assertTestDatabase();

    const email =
        `verification-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    // Register

    const registerResponse = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `Verification ${role} Test`,
            email,
            password
        }
    );

    assert.equal(
        registerResponse.status,
        201,
        "Test user registration failed"
    );

    // Promote within test DB only.

    await assertTestDatabase();

    const result = await pool.query<{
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

    const userId = result.rows[0]?.id;

    assert.ok(userId);

    // Login

    const loginResponse = await apiRequest(
        "/api/auth/login",
        "POST",
        undefined,
        {
            email,
            password
        }
    );

    assert.equal(loginResponse.status, 200);

    const loginData = await loginResponse.json() as {
        accessToken: string;
    };

    assert.ok(loginData.accessToken);

    return {
        id: String(userId),
        token: loginData.accessToken
    };
}

// ========================================
// FUTURE EVENT DATES
// ========================================

function futureEventDates() {

    const start = new Date(
        Date.now() + 30 * 24 * 60 * 60 * 1000
    );

    const end = new Date(
        start.getTime() + 4 * 60 * 60 * 1000
    );

    return {
        startsAt: start.toISOString(),
        endsAt: end.toISOString()
    };
}

// ========================================
// MAIN TEST SUITE
// ========================================

test(
    "CrowdGate QR Ticket Verification Tests",
    async (t) => {

        await assertTestDatabase();

        // ====================================
        // CREATE TEST ACCOUNTS
        // ====================================

        const organizer =
            await createTestUser("ORGANIZER");

        const attendee =
            await createTestUser("ATTENDEE");

        const staffA =
            await createTestUser("STAFF");

        const staffB =
            await createTestUser("STAFF");

        const unassignedStaff =
            await createTestUser("STAFF");

        const dates = futureEventDates();

        // ====================================
        // CREATE EVENT
        // ====================================

        const eventResponse = await apiRequest(
            "/api/events",
            "POST",
            organizer.token,
            {
                title:
                    `Verification Event ${randomUUID().slice(0, 8)}`,

                description:
                    "Automated QR verification tests",

                venue: "Mumbai Test Venue",

                startsAt: dates.startsAt,

                endsAt: dates.endsAt,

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
        // CREATE TWO GATES
        // ====================================

        async function createGate(
            name: string
        ): Promise<string> {

            const response = await apiRequest(
                `/api/events/${eventId}/gates`,
                "POST",
                organizer.token,
                { name }
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(
                response.status,
                201,
                JSON.stringify(data)
            );

            assert.ok(data.gate?.id);

            return String(data.gate.id);
        }

        const mainGateId =
            await createGate("Main Entrance");

        const vipGateId =
            await createGate("VIP Entrance");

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

        assert.equal(
            categoryResponse.status,
            201,
            JSON.stringify(categoryData)
        );

        assert.ok(categoryData.category?.id);

        const categoryId =
            String(categoryData.category.id);

        // ====================================
        // PERMIT CATEGORY AT MAIN GATE ONLY
        // ====================================

        const permissionResponse = await apiRequest(
            `/api/events/${eventId}/gate-permissions`,
            "POST",
            organizer.token,
            {
                categoryId,
                gateId: mainGateId
            }
        );

        assert.equal(
            permissionResponse.status,
            201
        );

        // ====================================
        // ASSIGN STAFF TO GATES
        // ====================================

        async function assignStaff(
            staffId: string,
            gateId: string
        ): Promise<void> {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                organizer.token,
                {
                    staffId,
                    gateId
                }
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(
                response.status,
                201,
                JSON.stringify(data)
            );
        }

        await assignStaff(staffA.id, mainGateId);

        await assignStaff(staffB.id, vipGateId);

        // ====================================
        // PUBLISH EVENT
        // ====================================

        const publishResponse = await apiRequest(
            `/api/events/${eventId}/publish`,
            "PATCH",
            organizer.token
        );

        assert.equal(
            publishResponse.status,
            200
        );

        // ====================================
        // ISSUE TEST TICKETS
        // ====================================

        async function issueTicket(): Promise<string> {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                organizer.token,
                {
                    attendeeId: attendee.id,
                    categoryId
                }
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(
                response.status,
                201,
                JSON.stringify(data)
            );

            assert.ok(data.ticket?.id);

            return String(data.ticket.id);
        }

        const ticket1Id = await issueTicket();

        const ticket2Id = await issueTicket();

        // ====================================
        // GET RAW TOKEN FOR TESTING
        // ====================================

        async function getTestToken(
            ticketId: string
        ): Promise<string> {

            await assertTestDatabase();

            const result = await pool.query<{
                token_ciphertext: string;
                token_iv: string;
                token_auth_tag: string;
            }>(
                `
                SELECT
                    token_ciphertext,
                    token_iv,
                    token_auth_tag

                FROM tickets

                WHERE id = $1
                  AND event_id = $2
                `,
                [ticketId, eventId]
            );

            const ticket = result.rows[0];

            assert.ok(ticket);

            return decryptTicketToken({
                ciphertext: ticket.token_ciphertext,
                iv: ticket.token_iv,
                authTag: ticket.token_auth_tag
            });
        }

        const token1 =
            await getTestToken(ticket1Id);

        const token2 =
            await getTestToken(ticket2Id);

        // ====================================
        // OPEN EVENT FOR VERIFICATION
        // ====================================

        // Ticket issuance requires a future event.
        // Verification requires an event taking
        // place right now.
        //
        // Update only this newly created event
        // inside the isolated test database.

        await assertTestDatabase();

        const timingResult = await pool.query(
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

        assert.equal(
            timingResult.rowCount,
            1,
            "Unable to open verification test event"
        );

        // ====================================
        // VERIFICATION HELPER
        // ====================================

        async function scanTicket(
            token: string,
            gateId: string,
            staffToken: string
        ): Promise<{
            status: number;
            body: ApiResponse;
        }> {

            const response = await apiRequest(
                "/api/tickets/verify",
                "POST",
                staffToken,
                {
                    token,
                    gateId
                }
            );

            const body =
                await response.json() as ApiResponse;

            return {
                status: response.status,
                body
            };
        }

        // ====================================
        // TEST 1: VALID SCAN
        // ====================================

        await t.test(
            "Assigned staff approves valid ticket",
            async () => {

                const result = await scanTicket(
                    token1,
                    mainGateId,
                    staffA.token
                );

                assert.equal(
                    result.status,
                    200
                );

                assert.equal(
                    result.body.decision,
                    "APPROVED"
                );

                assert.equal(
                    result.body.success,
                    true
                );
            }
        );

        // ====================================
        // TEST 2: TICKET BECOMES USED
        // ====================================

        await t.test(
            "Approved ticket becomes USED",
            async () => {

                const result = await pool.query<{
                    status: string;
                    used_gate_id: string | null;
                }>(
                    `
                    SELECT status, used_gate_id
                    FROM tickets
                    WHERE id = $1
                    `,
                    [ticket1Id]
                );

                assert.equal(
                    result.rows[0]?.status,
                    "USED"
                );

                assert.equal(
                    String(result.rows[0]?.used_gate_id),
                    mainGateId
                );
            }
        );

        // ====================================
        // TEST 3: DUPLICATE SCAN
        // ====================================

        await t.test(
            "Second scan is denied as ALREADY_USED",
            async () => {

                const result = await scanTicket(
                    token1,
                    mainGateId,
                    staffA.token
                );

                assert.equal(result.status, 200);

                assert.equal(
                    result.body.decision,
                    "DENIED"
                );

                assert.equal(
                    result.body.code,
                    "ALREADY_USED"
                );
            }
        );

        // ====================================
        // TEST 4: UNKNOWN TOKEN
        // ====================================

        await t.test(
            "Unknown QR token is rejected",
            async () => {

                const result = await scanTicket(
                    "f".repeat(64),
                    mainGateId,
                    staffA.token
                );

                assert.equal(result.status, 200);

                assert.equal(
                    result.body.decision,
                    "DENIED"
                );

                assert.equal(
                    result.body.code,
                    "INVALID_TICKET"
                );
            }
        );

        // ====================================
        // TEST 5: UNASSIGNED STAFF
        // ====================================

        await t.test(
            "Unassigned staff cannot approve tickets",
            async () => {

                const result = await scanTicket(
                    token2,
                    mainGateId,
                    unassignedStaff.token
                );

                assert.equal(result.status, 200);

                assert.equal(
                    result.body.decision,
                    "DENIED"
                );

                assert.equal(
                    result.body.code,
                    "GATE_NOT_AUTHORIZED"
                );
            }
        );

        // ====================================
        // TEST 6: WRONG STAFF GATE
        // ====================================

        await t.test(
            "Staff cannot scan at another gate",
            async () => {

                const result = await scanTicket(
                    token2,
                    vipGateId,
                    staffA.token
                );

                assert.equal(result.status, 200);

                assert.equal(
                    result.body.code,
                    "GATE_NOT_AUTHORIZED"
                );
            }
        );

        // ====================================
        // TEST 7: WRONG CATEGORY GATE
        // ====================================

        await t.test(
            "Ticket is rejected at unauthorized gate",
            async () => {

                const result = await scanTicket(
                    token2,
                    vipGateId,
                    staffB.token
                );

                assert.equal(result.status, 200);

                assert.equal(
                    result.body.decision,
                    "DENIED"
                );

                assert.equal(
                    result.body.code,
                    "GATE_NOT_AUTHORIZED"
                );
            }
        );

        // ====================================
        // TEST 8: ATTENDEE ROLE RESTRICTION
        // ====================================

        await t.test(
            "Attendee cannot verify tickets",
            async () => {

                const response = await apiRequest(
                    "/api/tickets/verify",
                    "POST",
                    attendee.token,
                    {
                        token: token2,
                        gateId: mainGateId
                    }
                );

                assert.equal(response.status, 403);
            }
        );

        // ====================================
        // TEST 9: ORGANIZER RESTRICTION
        // ====================================

        await t.test(
            "Organizer cannot verify tickets",
            async () => {

                const response = await apiRequest(
                    "/api/tickets/verify",
                    "POST",
                    organizer.token,
                    {
                        token: token2,
                        gateId: mainGateId
                    }
                );

                assert.equal(response.status, 403);
            }
        );

        // ====================================
        // TEST 10: MISSING JWT
        // ====================================

        await t.test(
            "Verification requires authentication",
            async () => {

                const response = await apiRequest(
                    "/api/tickets/verify",
                    "POST",
                    undefined,
                    {
                        token: token2,
                        gateId: mainGateId
                    }
                );

                assert.equal(response.status, 401);
            }
        );

        // ====================================
        // TEST 11: INVALID TOKEN
        // ====================================

        await t.test(
            "Invalid QR token format is rejected",
            async () => {

                const response = await apiRequest(
                    "/api/tickets/verify",
                    "POST",
                    staffA.token,
                    {
                        token: "invalid-token",
                        gateId: mainGateId
                    }
                );

                assert.equal(response.status, 400);
            }
        );

        // ====================================
        // TEST 12: INVALID GATE ID
        // ====================================

        await t.test(
            "Invalid gate ID is rejected",
            async () => {

                const response = await apiRequest(
                    "/api/tickets/verify",
                    "POST",
                    staffA.token,
                    {
                        token: token2,
                        gateId: "invalid"
                    }
                );

                assert.equal(response.status, 400);
            }
        );

        // ====================================
        // TEST 13: APPROVED SCAN AUDIT LOG
        // ====================================

        await t.test(
            "Approved scan creates audit log",
            async () => {

                const result = await pool.query<{
                    result: string;
                    ticket_id: string;
                }>(
                    `
                    SELECT result, ticket_id

                    FROM scan_logs

                    WHERE ticket_id = $1
                      AND event_id = $2
                      AND result = 'APPROVED'
                    `,
                    [ticket1Id, eventId]
                );

                assert.equal(
                    result.rows.length,
                    1
                );

                assert.equal(
                    result.rows[0].result,
                    "APPROVED"
                );
            }
        );

        // ====================================
        // TEST 14: DENIED SCAN AUDIT LOG
        // ====================================

        await t.test(
            "Repeated scan creates denial audit log",
            async () => {

                const result = await pool.query<{
                    result: string;
                    failure_reason: string | null;
                }>(
                    `
                    SELECT
                        result,
                        failure_reason

                    FROM scan_logs

                    WHERE ticket_id = $1
                      AND event_id = $2
                      AND result = 'ALREADY_USED'
                    `,
                    [ticket1Id, eventId]
                );

                assert.equal(
                    result.rows.length,
                    1
                );

                assert.equal(
                    result.rows[0].failure_reason,
                    "ALREADY_USED"
                );
            }
        );

    }
);