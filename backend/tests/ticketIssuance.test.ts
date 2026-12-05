import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { pool } from "../src/database/database.js";

// ========================================
// CONFIGURATION
// ========================================

const BASE_URL = "http://localhost:3000";
const TEST_DATABASE = "crowdgate_test_db";

type UserRole = "ATTENDEE" | "STAFF" | "ORGANIZER";

// ========================================
// TYPES
// ========================================

interface TestUser {
    id: string;
    token: string;
}

interface TicketRecord {
    id: string;
    event_id: string;
    attendee_id: string;
    category_id: string;
    status: string;
}

interface ApiResponse {
    success: boolean;
    message?: string;

    event?: {
        id: string;
    };

    gate?: {
        id: string;
    };

    category?: {
        id: string;
    };

    permission?: {
        id: string;
    };

    ticket?: TicketRecord;
}

// ========================================
// DATABASE SAFETY CHECK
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
        "STOP: Direct PostgreSQL connection is not using test DB"
    );

    const response = await fetch(
        `${BASE_URL}/api/test/database`
    );

    assert.equal(
        response.status,
        200,
        "Test database endpoint unavailable"
    );

    const data = await response.json() as {
        database: string;
    };

    assert.equal(
        data.database,
        TEST_DATABASE,
        "STOP: API server is not using test DB"
    );
}

// ========================================
// API REQUEST HELPER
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
        `issuance-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registerResponse = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `Ticket ${role} Test`,
            email,
            password
        }
    );

    assert.equal(
        registerResponse.status,
        201,
        "Test account registration failed"
    );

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

    const loginResponse = await apiRequest(
        "/api/auth/login",
        "POST",
        undefined,
        {
            email,
            password
        }
    );

    assert.equal(
        loginResponse.status,
        200,
        "Test login failed"
    );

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
// TICKET ISSUANCE TEST SUITE
// ========================================

test("CrowdGate Ticket Issuance Tests", async (t) => {

    await assertTestDatabase();

    // ====================================
    // CREATE TEST USERS
    // ====================================

    const organizer1 =
        await createTestUser("ORGANIZER");

    const organizer2 =
        await createTestUser("ORGANIZER");

    const attendee1 =
        await createTestUser("ATTENDEE");

    const attendee2 =
        await createTestUser("ATTENDEE");

    const attendee3 =
        await createTestUser("ATTENDEE");

    const staff =
        await createTestUser("STAFF");

    // ====================================
    // CREATE EVENT
    // ====================================

    const dates = futureEventDates();

    const eventResponse = await apiRequest(
        "/api/events",
        "POST",
        organizer1.token,
        {
            title:
                `Ticket Issuance ${randomUUID().slice(0, 8)}`,
            description:
                "Automated ticket issuance testing",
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
    // CREATE GATE
    // ====================================

    const gateResponse = await apiRequest(
        `/api/events/${eventId}/gates`,
        "POST",
        organizer1.token,
        {
            name: "Main Entrance"
        }
    );

    const gateData =
        await gateResponse.json() as ApiResponse;

    assert.equal(
        gateResponse.status,
        201,
        JSON.stringify(gateData)
    );

    assert.ok(gateData.gate?.id);

    const gateId = String(gateData.gate.id);

    // ====================================
    // CREATE CATEGORY WITH QUOTA 2
    // ====================================

    const categoryResponse = await apiRequest(
        `/api/events/${eventId}/ticket-categories`,
        "POST",
        organizer1.token,
        {
            name: "General Admission",
            quota: 2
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
    // CREATE GATE PERMISSION
    // ====================================

    const permissionResponse = await apiRequest(
        `/api/events/${eventId}/gate-permissions`,
        "POST",
        organizer1.token,
        {
            categoryId,
            gateId
        }
    );

    const permissionData =
        await permissionResponse.json() as ApiResponse;

    assert.equal(
        permissionResponse.status,
        201,
        JSON.stringify(permissionData)
    );

    // ====================================
    // TEST 18: DRAFT EVENT RESTRICTION
    // ====================================

    await t.test(
        "Cannot issue ticket for DRAFT event",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                organizer1.token,
                {
                    attendeeId: attendee1.id,
                    categoryId
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // PUBLISH EVENT
    // ====================================

    const publishResponse = await apiRequest(
        `/api/events/${eventId}/publish`,
        "PATCH",
        organizer1.token
    );

    assert.equal(
        publishResponse.status,
        200,
        "Could not publish ticket test event"
    );

    let ticket1Id = "";
    let ticket2Id = "";

    // ====================================
    // TEST 1: ISSUE FIRST TICKET
    // ====================================

    await t.test(
        "Organizer can issue ticket",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                organizer1.token,
                {
                    attendeeId: attendee1.id,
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

            ticket1Id = String(data.ticket.id);
        }
    );

    // ====================================
    // TEST 2: ACTIVE STATUS
    // ====================================

    await t.test(
        "New ticket has ACTIVE status",
        async () => {

            const result = await pool.query<{
                status: string;
            }>(
                `
                SELECT status
                FROM tickets
                WHERE id = $1
                `,
                [ticket1Id]
            );

            assert.equal(
                result.rows[0]?.status,
                "ACTIVE"
            );
        }
    );

    // ====================================
    // TEST 3: ATTENDEE OWNERSHIP
    // ====================================

    await t.test(
        "Ticket belongs to correct attendee",
        async () => {

            const result = await pool.query<{
                attendee_id: string;
            }>(
                `
                SELECT attendee_id
                FROM tickets
                WHERE id = $1
                `,
                [ticket1Id]
            );

            assert.equal(
                String(result.rows[0]?.attendee_id),
                attendee1.id
            );
        }
    );

    // ====================================
    // TEST 4: CATEGORY OWNERSHIP
    // ====================================

    await t.test(
        "Ticket belongs to correct category",
        async () => {

            const result = await pool.query<{
                category_id: string;
                event_id: string;
            }>(
                `
                SELECT category_id, event_id
                FROM tickets
                WHERE id = $1
                `,
                [ticket1Id]
            );

            assert.equal(
                String(result.rows[0]?.category_id),
                categoryId
            );

            assert.equal(
                String(result.rows[0]?.event_id),
                eventId
            );
        }
    );

    // ====================================
    // TEST 5: ISSUE SECOND TICKET
    // ====================================

    await t.test(
        "Organizer can issue second ticket",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                organizer1.token,
                {
                    attendeeId: attendee2.id,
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

            ticket2Id = String(data.ticket.id);

            assert.notEqual(
                ticket1Id,
                ticket2Id
            );
        }
    );

    // ====================================
    // TEST 6: QUOTA EXCEEDED
    // ====================================

    await t.test(
        "Category quota cannot be exceeded",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                organizer1.token,
                {
                    attendeeId: attendee3.id,
                    categoryId
                }
            );

            assert.equal(response.status, 409);
        }
    );

    // ====================================
    // TEST 7: UNIQUE TOKENS
    // ====================================

    await t.test(
        "Tickets have unique token hashes",
        async () => {

            const result = await pool.query<{
                token_hash: string;
            }>(
                `
                SELECT token_hash
                FROM tickets
                WHERE id IN ($1, $2)
                `,
                [ticket1Id, ticket2Id]
            );

            assert.equal(result.rows.length, 2);

            assert.notEqual(
                result.rows[0].token_hash,
                result.rows[1].token_hash
            );
        }
    );

    // ====================================
    // TEST 8: ENCRYPTED TOKEN STORAGE
    // ====================================

    await t.test(
        "Ticket token is stored encrypted",
        async () => {

            const result = await pool.query<{
                token_hash: string;
                token_ciphertext: string | null;
                token_iv: string | null;
                token_auth_tag: string | null;
            }>(
                `
                SELECT
                    token_hash,
                    token_ciphertext,
                    token_iv,
                    token_auth_tag
                FROM tickets
                WHERE id = $1
                `,
                [ticket1Id]
            );

            const ticket = result.rows[0];

            assert.ok(ticket);

            assert.match(
                ticket.token_hash,
                /^[a-f0-9]{64}$/
            );

            assert.ok(ticket.token_ciphertext);
            assert.ok(ticket.token_iv);
            assert.ok(ticket.token_auth_tag);

            assert.notEqual(
                ticket.token_ciphertext,
                ticket.token_hash
            );
        }
    );

    // ====================================
    // TEST 9: TOKEN NOT IN API RESPONSE
    // ====================================

    await t.test(
        "Issued ticket response hides token data",
        async () => {

            const response = await apiRequest(
                `/api/tickets/mine`,
                "GET",
                attendee1.token
            );

            assert.equal(response.status, 200);

            const data = await response.json();

            const body = JSON.stringify(data);

            assert.equal(
                body.includes("token_hash"),
                false
            );

            assert.equal(
                body.includes("token_ciphertext"),
                false
            );

            assert.equal(
                body.includes("token_auth_tag"),
                false
            );
        }
    );

    // ====================================
    // TEST 10: ORGANIZER OWNERSHIP
    // ====================================

    await t.test(
        "Another organizer cannot issue ticket",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                organizer2.token,
                {
                    attendeeId: attendee3.id,
                    categoryId
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 11: ATTENDEE RESTRICTION
    // ====================================

    await t.test(
        "Attendee cannot issue tickets",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                attendee1.token,
                {
                    attendeeId: attendee3.id,
                    categoryId
                }
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 12: STAFF RESTRICTION
    // ====================================

    await t.test(
        "Staff cannot issue tickets",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                staff.token,
                {
                    attendeeId: attendee3.id,
                    categoryId
                }
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 13: INVALID ATTENDEE ID
    // ====================================

    await t.test(
        "Invalid attendee ID is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                organizer1.token,
                {
                    attendeeId: "invalid",
                    categoryId
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 14: INVALID CATEGORY ID
    // ====================================

    await t.test(
        "Invalid category ID is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                organizer1.token,
                {
                    attendeeId: attendee3.id,
                    categoryId: "invalid"
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 15: INVALID EVENT ID
    // ====================================

    await t.test(
        "Invalid event ID is rejected",
        async () => {

            const response = await apiRequest(
                "/api/events/invalid/tickets",
                "POST",
                organizer1.token,
                {
                    attendeeId: attendee3.id,
                    categoryId
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 16: MISSING JWT
    // ====================================

    await t.test(
        "Ticket issuance requires authentication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                undefined,
                {
                    attendeeId: attendee3.id,
                    categoryId
                }
            );

            assert.equal(response.status, 401);
        }
    );

    // ====================================
    // TEST 17: NONEXISTENT ATTENDEE
    // ====================================

    await t.test(
        "Nonexistent attendee cannot receive ticket",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/tickets`,
                "POST",
                organizer1.token,
                {
                    attendeeId: "9223372036854775807",
                    categoryId
                }
            );

            assert.equal(response.status, 404);
        }
    );

});