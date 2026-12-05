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

interface GatePermission {
    id: string;
    event_id: string;
    category_id: string;
    gate_id: string;
}

interface ApiResponse {
    success: boolean;
    message?: string;

    event?: {
        id: string;
        status: string;
    };

    gate?: {
        id: string;
    };

    category?: {
        id: string;
    };

    permission?: GatePermission;

    permissions?: GatePermission[];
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
    role: UserRole
): Promise<TestUser> {

    await assertTestDatabase();

    const email =
        `permission-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registerResponse = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `Permission ${role} Test`,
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
// GATE PERMISSION TESTS
// ========================================

test("CrowdGate Gate Permission Tests", async (t) => {

    await assertTestDatabase();

    // ====================================
    // CREATE TEST ACCOUNTS
    // ====================================

    const organizer1 = await createTestUser("ORGANIZER");
    const organizer2 = await createTestUser("ORGANIZER");
    const attendee = await createTestUser("ATTENDEE");
    const staff = await createTestUser("STAFF");

    const dates = futureEventDates();

    // ====================================
    // CREATE EVENT 1
    // ====================================

    const eventResponse = await apiRequest(
        "/api/events",
        "POST",
        organizer1.token,
        {
            title: `Permission Test ${randomUUID().slice(0, 8)}`,
            description: "Automated gate permission tests",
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

    assert.ok(eventData.event?.id);

    const eventId = String(eventData.event.id);

    // ====================================
    // CREATE EVENT 2
    // ====================================

    const secondEventResponse = await apiRequest(
        "/api/events",
        "POST",
        organizer1.token,
        {
            title: `Other Event ${randomUUID().slice(0, 8)}`,
            description: "Cross-event permission tests",
            venue: "Second Mumbai Venue",
            startsAt: dates.startsAt,
            endsAt: dates.endsAt,
            capacity: 500
        }
    );

    const secondEventData =
        await secondEventResponse.json() as ApiResponse;

    assert.equal(secondEventResponse.status, 201);

    assert.ok(secondEventData.event?.id);

    const otherEventId =
        String(secondEventData.event.id);

    // ====================================
    // CREATE GATES
    // ====================================

    async function createGate(
        id: string,
        name: string
    ): Promise<string> {

        const response = await apiRequest(
            `/api/events/${id}/gates`,
            "POST",
            organizer1.token,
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
        await createGate(eventId, "Main Entrance");

    const vipGateId =
        await createGate(eventId, "VIP Entrance");

    const otherGateId =
        await createGate(otherEventId, "Other Event Gate");

    // ====================================
    // CREATE CATEGORIES
    // ====================================

    async function createCategory(
        id: string,
        name: string,
        quota: number
    ): Promise<string> {

        const response = await apiRequest(
            `/api/events/${id}/ticket-categories`,
            "POST",
            organizer1.token,
            {
                name,
                quota
            }
        );

        const data =
            await response.json() as ApiResponse;

        assert.equal(
            response.status,
            201,
            JSON.stringify(data)
        );

        assert.ok(data.category?.id);

        return String(data.category.id);
    }

    const generalCategoryId =
        await createCategory(eventId, "General", 300);

    const vipCategoryId =
        await createCategory(eventId, "VIP", 150);

    const otherCategoryId =
        await createCategory(otherEventId, "Other Category", 100);

    let permissionId = "";

    // ====================================
    // TEST 1: CREATE PERMISSION
    // ====================================

    await t.test(
        "Organizer can create gate permission",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: generalCategoryId,
                    gateId: mainGateId
                }
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(
                response.status,
                201,
                JSON.stringify(data)
            );

            assert.ok(data.permission?.id);

            permissionId = String(data.permission.id);
        }
    );

    // ====================================
    // TEST 2: VERIFY IDS
    // ====================================

    await t.test(
        "Permission stores correct category and gate IDs",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(response.status, 200);

            const permission =
                data.permissions?.find(
                    (item) =>
                        String(item.id) === permissionId
                );

            assert.ok(permission);

            assert.equal(
                String(permission.category_id),
                generalCategoryId
            );

            assert.equal(
                String(permission.gate_id),
                mainGateId
            );
        }
    );

    // ====================================
    // TEST 3: LIST PERMISSIONS
    // ====================================

    await t.test(
        "Organizer can list gate permissions",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(response.status, 200);

            assert.ok(
                Array.isArray(data.permissions)
            );
        }
    );

    // ====================================
    // TEST 4: SECOND PERMISSION
    // ====================================

    await t.test(
        "Organizer can create another permission",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: vipCategoryId,
                    gateId: vipGateId
                }
            );

            assert.equal(response.status, 201);
        }
    );

    // ====================================
    // TEST 5: DUPLICATE
    // ====================================

    await t.test(
        "Duplicate gate permission is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: generalCategoryId,
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 409);
        }
    );

    // ====================================
    // TEST 6: CROSS-EVENT CATEGORY
    // ====================================

    await t.test(
        "Category from another event is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: otherCategoryId,
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 7: CROSS-EVENT GATE
    // ====================================

    await t.test(
        "Gate from another event is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: generalCategoryId,
                    gateId: otherGateId
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 8: NONEXISTENT CATEGORY
    // ====================================

    await t.test(
        "Nonexistent category is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: "9223372036854775807",
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 9: NONEXISTENT GATE
    // ====================================

    await t.test(
        "Nonexistent gate is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: generalCategoryId,
                    gateId: "9223372036854775807"
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 10: OWNERSHIP
    // ====================================

    await t.test(
        "Another organizer cannot create permission",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer2.token,
                {
                    categoryId: generalCategoryId,
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 11: ATTENDEE RESTRICTION
    // ====================================

    await t.test(
        "Attendee cannot create permission",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                attendee.token,
                {
                    categoryId: generalCategoryId,
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 12: STAFF RESTRICTION
    // ====================================

    await t.test(
        "Staff cannot create permission",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                staff.token,
                {
                    categoryId: generalCategoryId,
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 13: MISSING JWT
    // ====================================

    await t.test(
        "Gate permission requires authentication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                undefined,
                {
                    categoryId: generalCategoryId,
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 401);
        }
    );

    // ====================================
    // TEST 14: INVALID CATEGORY ID
    // ====================================

    await t.test(
        "Invalid category ID is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: "invalid",
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 15: INVALID GATE ID
    // ====================================

    await t.test(
        "Invalid gate ID is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: generalCategoryId,
                    gateId: "invalid"
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 16: INVALID EVENT ID
    // ====================================

    await t.test(
        "Invalid event ID is rejected",
        async () => {

            const response = await apiRequest(
                "/api/events/invalid/gate-permissions",
                "POST",
                organizer1.token,
                {
                    categoryId: generalCategoryId,
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 17: INACTIVE GATE
    // ====================================

    await t.test(
        "Cannot create permission for inactive gate",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gates/${mainGateId}/status`,
                "PATCH",
                organizer1.token,
                {
                    isActive: false
                }
            );

            assert.equal(response.status, 200);

            const permissionResponse = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: vipCategoryId,
                    gateId: mainGateId
                }
            );

            assert.equal(permissionResponse.status, 404);

            // Restore gate status.

            const restoreResponse = await apiRequest(
                `/api/events/${eventId}/gates/${mainGateId}/status`,
                "PATCH",
                organizer1.token,
                {
                    isActive: true
                }
            );

            assert.equal(restoreResponse.status, 200);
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

    assert.equal(publishResponse.status, 200);

    // ====================================
    // TEST 18: PERMISSION AFTER PUBLISH
    // ====================================

    await t.test(
        "Cannot create permission after publication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/gate-permissions`,
                "POST",
                organizer1.token,
                {
                    categoryId: vipCategoryId,
                    gateId: mainGateId
                }
            );

            assert.equal(response.status, 404);
        }
    );

});