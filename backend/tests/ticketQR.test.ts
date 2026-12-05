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

interface ApiResponse {
    success: boolean;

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

    tickets?: Array<{
        id: string;
    }>;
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
        "STOP: Direct DB is not test database"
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
        "STOP: API is not using test database"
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
        `qr-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registerResponse = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `QR ${role} Test`,
            email,
            password
        }
    );

    assert.equal(registerResponse.status, 201);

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

    assert.equal(loginResponse.status, 200);

    const loginData = await loginResponse.json() as {
        accessToken: string;
    };

    assert.ok(loginData.accessToken);

    return {
        id: userId,
        token: loginData.accessToken
    };
}

// ========================================
// EVENT DATES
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
// QR TESTS
// ========================================

test("CrowdGate QR Retrieval Tests", async (t) => {

    await assertTestDatabase();

    const organizer = await createTestUser("ORGANIZER");
    const attendee1 = await createTestUser("ATTENDEE");
    const attendee2 = await createTestUser("ATTENDEE");
    const staff = await createTestUser("STAFF");

    const dates = futureEventDates();

    // CREATE EVENT

    const eventResponse = await apiRequest(
        "/api/events",
        "POST",
        organizer.token,
        {
            title: `QR Test Event ${randomUUID().slice(0, 8)}`,
            description: "Automated QR retrieval tests",
            venue: "Mumbai Test Venue",
            startsAt: dates.startsAt,
            endsAt: dates.endsAt,
            capacity: 100
        }
    );

    assert.equal(eventResponse.status, 201);

    const eventData =
        await eventResponse.json() as ApiResponse;

    assert.ok(eventData.event?.id);

    const eventId = String(eventData.event.id);

    // CREATE GATE

    const gateResponse = await apiRequest(
        `/api/events/${eventId}/gates`,
        "POST",
        organizer.token,
        {
            name: "Main Entrance"
        }
    );

    assert.equal(gateResponse.status, 201);

    const gateData =
        await gateResponse.json() as ApiResponse;

    assert.ok(gateData.gate?.id);

    const gateId = String(gateData.gate.id);

    // CREATE CATEGORY

    const categoryResponse = await apiRequest(
        `/api/events/${eventId}/ticket-categories`,
        "POST",
        organizer.token,
        {
            name: "General Admission",
            quota: 10
        }
    );

    assert.equal(categoryResponse.status, 201);

    const categoryData =
        await categoryResponse.json() as ApiResponse;

    assert.ok(categoryData.category?.id);

    const categoryId = String(categoryData.category.id);

    // CREATE GATE PERMISSION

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

    // PUBLISH EVENT

    const publishResponse = await apiRequest(
        `/api/events/${eventId}/publish`,
        "PATCH",
        organizer.token
    );

    assert.equal(publishResponse.status, 200);

    // ISSUE TICKET

    const ticketResponse = await apiRequest(
        `/api/events/${eventId}/tickets`,
        "POST",
        organizer.token,
        {
            attendeeId: attendee1.id,
            categoryId
        }
    );

    assert.equal(ticketResponse.status, 201);

    const ticketData =
        await ticketResponse.json() as ApiResponse;

    assert.ok(ticketData.ticket?.id);

    const ticketId = String(ticketData.ticket.id);

    // ====================================
    // TEST 1: LIST TICKETS
    // ====================================

    await t.test(
        "Attendee can list own tickets",
        async () => {

            const response = await apiRequest(
                "/api/tickets/mine",
                "GET",
                attendee1.token
            );

            assert.equal(response.status, 200);
        }
    );

    // ====================================
    // TEST 2: ISSUED TICKET APPEARS
    // ====================================

    await t.test(
        "Issued ticket appears in attendee list",
        async () => {

            const response = await apiRequest(
                "/api/tickets/mine",
                "GET",
                attendee1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.ok(
                data.tickets?.some(
                    (ticket) =>
                        String(ticket.id) === ticketId
                )
            );
        }
    );

    // ====================================
    // TEST 3: NO TOKEN SECRETS
    // ====================================

    await t.test(
        "Ticket listing hides token secrets",
        async () => {

            const response = await apiRequest(
                "/api/tickets/mine",
                "GET",
                attendee1.token
            );

            const body = await response.text();

            assert.equal(
                body.includes("token_hash"),
                false
            );

            assert.equal(
                body.includes("token_ciphertext"),
                false
            );

            assert.equal(
                body.includes("token_iv"),
                false
            );

            assert.equal(
                body.includes("token_auth_tag"),
                false
            );
        }
    );

    // ====================================
    // TEST 4: QR RETRIEVAL
    // ====================================

    await t.test(
        "Attendee can retrieve QR PNG",
        async () => {

            const response = await apiRequest(
                `/api/tickets/${ticketId}/qr`,
                "GET",
                attendee1.token
            );

            assert.equal(response.status, 200);

            assert.match(
                response.headers.get("content-type") ?? "",
                /image\/png/
            );
        }
    );

    // ====================================
    // TEST 5: PNG SIGNATURE
    // ====================================

    await t.test(
        "QR response contains valid PNG signature",
        async () => {

            const response = await apiRequest(
                `/api/tickets/${ticketId}/qr`,
                "GET",
                attendee1.token
            );

            assert.equal(response.status, 200);

            const bytes = Buffer.from(
                await response.arrayBuffer()
            );

            const pngSignature = Buffer.from([
                137, 80, 78, 71, 13, 10, 26, 10
            ]);

            assert.ok(
                bytes.subarray(0, 8).equals(pngSignature)
            );
        }
    );

    // ====================================
    // TEST 6: NO CACHE
    // ====================================

    await t.test(
        "QR response disables caching",
        async () => {

            const response = await apiRequest(
                `/api/tickets/${ticketId}/qr`,
                "GET",
                attendee1.token
            );

            assert.equal(response.status, 200);

            const cacheControl =
                response.headers.get("cache-control");

            assert.ok(
                cacheControl?.includes("no-store")
            );

            assert.ok(
                cacheControl?.includes("private")
            );
        }
    );

    // ====================================
    // TEST 7: OWNERSHIP
    // ====================================

    await t.test(
        "Another attendee cannot retrieve ticket QR",
        async () => {

            const response = await apiRequest(
                `/api/tickets/${ticketId}/qr`,
                "GET",
                attendee2.token
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 8: ORGANIZER ACCESS
    // ====================================

    await t.test(
        "Organizer cannot retrieve attendee QR",
        async () => {

            const response = await apiRequest(
                `/api/tickets/${ticketId}/qr`,
                "GET",
                organizer.token
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 9: STAFF ACCESS
    // ====================================

    await t.test(
        "Staff cannot retrieve attendee QR",
        async () => {

            const response = await apiRequest(
                `/api/tickets/${ticketId}/qr`,
                "GET",
                staff.token
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 10: NO JWT
    // ====================================

    await t.test(
        "QR retrieval requires authentication",
        async () => {

            const response = await apiRequest(
                `/api/tickets/${ticketId}/qr`,
                "GET"
            );

            assert.equal(response.status, 401);
        }
    );

    // ====================================
    // TEST 11: INVALID ID
    // ====================================

    await t.test(
        "Invalid ticket ID is rejected",
        async () => {

            const response = await apiRequest(
                "/api/tickets/invalid/qr",
                "GET",
                attendee1.token
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 12: UNKNOWN ID
    // ====================================

    await t.test(
        "Nonexistent ticket ID is rejected",
        async () => {

            const response = await apiRequest(
                "/api/tickets/9223372036854775807/qr",
                "GET",
                attendee1.token
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 13: TAMPERED HASH
    // ====================================

    await t.test(
        "Tampered token hash prevents QR generation",
        async () => {

            await assertTestDatabase();

            // Save original token hash.

            const original = await pool.query<{
                token_hash: string;
            }>(
                `
                SELECT token_hash
                FROM tickets
                WHERE id = $1
                `,
                [ticketId]
            );

            assert.ok(original.rows[0]);

            const originalHash =
                original.rows[0].token_hash;

            try {

                // Replace hash with a different
                // valid-looking SHA-256 value.

                await pool.query(
                    `
                    UPDATE tickets
                    SET token_hash = $1
                    WHERE id = $2
                    `,
                    ["0".repeat(64), ticketId]
                );

                const response = await apiRequest(
                    `/api/tickets/${ticketId}/qr`,
                    "GET",
                    attendee1.token
                );

                assert.equal(response.status, 409);

            } finally {

                // Restore the original hash.

                await pool.query(
                    `
                    UPDATE tickets
                    SET token_hash = $1
                    WHERE id = $2
                    `,
                    [originalHash, ticketId]
                );
            }
        }
    );

    // ====================================
    // TEST 14: MISSING ENCRYPTED TOKEN
    // ====================================

    await t.test(
        "Missing encrypted token prevents QR generation",
        async () => {

            await assertTestDatabase();

            const original = await pool.query<{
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
                `,
                [ticketId]
            );

            assert.ok(original.rows[0]);

            try {

                await pool.query(
                    `
                    UPDATE tickets
                    SET
                        token_ciphertext = NULL,
                        token_iv = NULL,
                        token_auth_tag = NULL
                    WHERE id = $1
                    `,
                    [ticketId]
                );

                const response = await apiRequest(
                    `/api/tickets/${ticketId}/qr`,
                    "GET",
                    attendee1.token
                );

                assert.equal(response.status, 409);

            } finally {

                await pool.query(
                    `
                    UPDATE tickets
                    SET
                        token_ciphertext = $1,
                        token_iv = $2,
                        token_auth_tag = $3
                    WHERE id = $4
                    `,
                    [
                        original.rows[0].token_ciphertext,
                        original.rows[0].token_iv,
                        original.rows[0].token_auth_tag,
                        ticketId
                    ]
                );
            }
        }
    );

    // ====================================
    // TEST 15: CANCEL EVENT
    // ====================================

    await t.test(
        "Cancelled event prevents QR retrieval",
        async () => {

            const cancelResponse = await apiRequest(
                `/api/events/${eventId}/cancel`,
                "PATCH",
                organizer.token
            );

            assert.equal(cancelResponse.status, 200);

            const response = await apiRequest(
                `/api/tickets/${ticketId}/qr`,
                "GET",
                attendee1.token
            );

            assert.equal(response.status, 404);
        }
    );

});