import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { pool } from "../src/database/database.js";

// ========================================
// CONFIGURATION
// ========================================

const BASE_URL = "http://localhost:3000";
const TEST_DATABASE = "crowdgate_test_db";

// ========================================
// TYPES
// ========================================

interface TestUser {
    id: string;
    token: string;
}

interface GateRecord {
    id: string;
    event_id: string;
    name: string;
    is_active: boolean;
}

interface ApiResponse {
    success: boolean;
    message?: string;
    gate?: GateRecord;
    gates?: GateRecord[];
    event?: {
        id: string;
        status: string;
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
        "STOP: Direct connection is not using test database"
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
    role: "ATTENDEE" | "ORGANIZER"
): Promise<TestUser> {

    const email =
        `gate-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registerResponse = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `Gate ${role} Test`,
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

    const updateResult = await pool.query<{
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

    const userId = updateResult.rows[0]?.id;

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
// FUTURE EVENT DATES
// ========================================

function futureDates() {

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
// GATE MANAGEMENT TESTS
// ========================================

test("CrowdGate Gate Management Tests", async (t) => {

    await assertTestDatabase();

    // Create isolated test accounts.

    const organizer1 = await createTestUser("ORGANIZER");
    const organizer2 = await createTestUser("ORGANIZER");
    const attendee = await createTestUser("ATTENDEE");

    // ====================================
    // CREATE EVENT
    // ====================================

    const dates = futureDates();

    const eventResponse = await apiRequest(
        "/api/events",
        "POST",
        organizer1.token,
        {
            title: `Gate Testing Event ${randomUUID().slice(0, 8)}`,
            description: "Automated gate management testing",
            venue: "Mumbai Test Venue",
            startsAt: dates.startsAt,
            endsAt: dates.endsAt,
            capacity: 500
        }
    );

    const eventData =
        await eventResponse.json() as ApiResponse;

    assert.equal(
        eventResponse.status,
        201,
        JSON.stringify(eventData)
    );

    const eventId = String(eventData.event?.id);

    assert.notEqual(eventId, "undefined");

    let gateId = "";

    // ====================================
    // TEST 1: CREATE GATE
    // ====================================

    await t.test(
        "Organizer can create gate",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates`,
                "POST",
                organizer1.token,
                {
                    name: "Main Entrance"
                }
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(
                response.status,
                201,
                JSON.stringify(data)
            );

            assert.ok(data.gate?.id);

            gateId = String(data.gate.id);
        }
    );

    // ====================================
    // TEST 2: DEFAULT STATUS
    // ====================================

    await t.test(
        "New gate is active by default",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates`,
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            const gate = data.gates?.find(
                (item) => String(item.id) === gateId
            );

            assert.equal(response.status, 200);

            assert.ok(gate);

            assert.equal(gate.is_active, true);
        }
    );

    // ====================================
    // TEST 3: LIST GATES
    // ====================================

    await t.test(
        "Organizer can list event gates",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates`,
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(response.status, 200);

            assert.ok(Array.isArray(data.gates));

            assert.ok(
                data.gates.some(
                    (gate) => String(gate.id) === gateId
                )
            );
        }
    );

    // ====================================
    // TEST 4: RENAME GATE
    // ====================================

    await t.test(
        "Organizer can rename gate",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates/${gateId}`,
                "PATCH",
                organizer1.token,
                {
                    name: "VIP Entrance"
                }
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(
                response.status,
                200,
                JSON.stringify(data)
            );

            assert.equal(
                data.gate?.name,
                "VIP Entrance"
            );
        }
    );

    // ====================================
    // TEST 5: DISABLE GATE
    // ====================================

    await t.test(
        "Organizer can deactivate gate",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates/${gateId}/status`,
                "PATCH",
                organizer1.token,
                {
                    isActive: false
                }
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(response.status, 200);

            assert.equal(
                data.gate?.is_active,
                false
            );
        }
    );

    // ====================================
    // TEST 6: ENABLE GATE
    // ====================================

    await t.test(
        "Organizer can reactivate gate",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates/${gateId}/status`,
                "PATCH",
                organizer1.token,
                {
                    isActive: true
                }
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(response.status, 200);

            assert.equal(
                data.gate?.is_active,
                true
            );
        }
    );

    // ====================================
    // TEST 7: OWNERSHIP SECURITY
    // ====================================

    await t.test(
        "Other organizer cannot rename gate",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates/${gateId}`,
                "PATCH",
                organizer2.token,
                {
                    name: "Unauthorized Gate"
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 8: ROLE AUTHORIZATION
    // ====================================

    await t.test(
        "Attendee cannot create gate",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates`,
                "POST",
                attendee.token,
                {
                    name: "Unauthorized Entrance"
                }
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 9: INVALID GATE NAME
    // ====================================

    await t.test(
        "Invalid gate name is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates`,
                "POST",
                organizer1.token,
                {
                    name: "AB"
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 10: DUPLICATE NAME
    // ====================================

    await t.test(
        "Duplicate gate name is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates`,
                "POST",
                organizer1.token,
                {
                    name: "VIP Entrance"
                }
            );

            assert.equal(response.status, 409);
        }
    );

    // ====================================
    // TEST 11: NONEXISTENT EVENT
    // ====================================

    await t.test(
        "Cannot create gate for nonexistent event",
        async () => {

            const response = await apiRequest(
                "/api/events/9223372036854775807/gates",
                "POST",
                organizer1.token,
                {
                    name: "Ghost Entrance"
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 12: MISSING JWT
    // ====================================

    await t.test(
        "Gate creation requires authentication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates`,
                "POST",
                undefined,
                {
                    name: "Guest Entrance"
                }
            );

            assert.equal(response.status, 401);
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
        "Failed to publish test event"
    );

    // ====================================
    // TEST 13: CREATION AFTER PUBLISH
    // ====================================

    await t.test(
        "Cannot create gate after event publication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates`,
                "POST",
                organizer1.token,
                {
                    name: "Late Entrance"
                }
            );

            assert.equal(response.status, 409);
        }
    );

    // ====================================
    // TEST 14: RENAME AFTER PUBLISH
    // ====================================

    await t.test(
        "Cannot rename gate after publication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates/${gateId}`,
                "PATCH",
                organizer1.token,
                {
                    name: "New Published Name"
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 15: STATUS AFTER PUBLISH
    // ====================================

    await t.test(
        "Cannot change gate status after publication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates/${gateId}/status`,
                "PATCH",
                organizer1.token,
                {
                    isActive: false
                }
            );

            assert.equal(response.status, 404);
        }
    );

});