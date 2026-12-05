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

interface CategoryRecord {
    id: string;
    event_id: string;
    name: string;
    quota: number;
}

interface ApiResponse {
    success: boolean;
    message?: string;

    event?: {
        id: string;
        status: string;
    };

    category?: CategoryRecord;

    categories?: CategoryRecord[];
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
        "Test database endpoint is unavailable"
    );

    const data = await response.json() as {
        database: string;
    };

    assert.equal(
        data.database,
        TEST_DATABASE,
        "STOP: Express API is not using test DB"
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

    const email =
        `category-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registerResponse = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `Category ${role} Test`,
            email,
            password
        }
    );

    assert.equal(registerResponse.status, 201);

    // Only modify the isolated test database.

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
// TICKET CATEGORY TEST SUITE
// ========================================

test("CrowdGate Ticket Category Tests", async (t) => {

    await assertTestDatabase();

    // ====================================
    // CREATE TEST USERS
    // ====================================

    const organizer1 = await createTestUser("ORGANIZER");
    const organizer2 = await createTestUser("ORGANIZER");
    const attendee = await createTestUser("ATTENDEE");
    const staff = await createTestUser("STAFF");

    // ====================================
    // CREATE TEST EVENT
    // ====================================

    const dates = futureEventDates();

    const eventResponse = await apiRequest(
        "/api/events",
        "POST",
        organizer1.token,
        {
            title: `Category Test ${randomUUID().slice(0, 8)}`,
            description: "Automated ticket category tests",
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

    let categoryId = "";

    // ====================================
    // TEST 1: CREATE CATEGORY
    // ====================================

    await t.test(
        "Organizer can create ticket category",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer1.token,
                {
                    name: "General Admission",
                    quota: 300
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

            categoryId = String(data.category.id);
        }
    );

    // ====================================
    // TEST 2: VERIFY CATEGORY QUOTA
    // ====================================

    await t.test(
        "Category stores correct quota",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(response.status, 200);

            const category = data.categories?.find(
                (item) =>
                    String(item.id) === categoryId
            );

            assert.ok(category);

            assert.equal(category.quota, 300);
        }
    );

    // ====================================
    // TEST 3: LIST CATEGORIES
    // ====================================

    await t.test(
        "Organizer can list ticket categories",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(response.status, 200);

            assert.ok(
                Array.isArray(data.categories)
            );
        }
    );

    // ====================================
    // TEST 4: CREATE SECOND CATEGORY
    // ====================================

    await t.test(
        "Organizer can create second category",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer1.token,
                {
                    name: "VIP",
                    quota: 150
                }
            );

            assert.equal(response.status, 201);
        }
    );

    // ====================================
    // TEST 5: SINGLE QUOTA EXCEEDS CAPACITY
    // ====================================

    await t.test(
        "Category quota cannot exceed event capacity",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer1.token,
                {
                    name: "Oversized Category",
                    quota: 501
                }
            );

            assert.equal(response.status, 409);
        }
    );

    // ====================================
    // TEST 6: COMBINED QUOTAS EXCEED CAPACITY
    // ====================================

    await t.test(
        "Combined category quotas cannot exceed capacity",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer1.token,
                {
                    name: "Extra Category",
                    quota: 100
                }
            );

            // Already allocated: 300 + 150 = 450.
            // Adding 100 would exceed 500.

            assert.equal(response.status, 409);
        }
    );

    // ====================================
    // TEST 7: DUPLICATE CATEGORY
    // ====================================

    await t.test(
        "Duplicate category name is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer1.token,
                {
                    name: "VIP",
                    quota: 10
                }
            );

            assert.equal(response.status, 409);
        }
    );

    // ====================================
    // TEST 8: INVALID CATEGORY NAME
    // ====================================

    await t.test(
        "Invalid category name is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer1.token,
                {
                    name: "A",
                    quota: 10
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 9: NEGATIVE QUOTA
    // ====================================

    await t.test(
        "Negative quota is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer1.token,
                {
                    name: "Negative Test",
                    quota: -10
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 10: DECIMAL QUOTA
    // ====================================

    await t.test(
        "Decimal quota is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer1.token,
                {
                    name: "Decimal Test",
                    quota: 10.5
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 11: ORGANIZER OWNERSHIP
    // ====================================

    await t.test(
        "Another organizer cannot create category",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer2.token,
                {
                    name: "Unauthorized Category",
                    quota: 10
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 12: ATTENDEE RESTRICTION
    // ====================================

    await t.test(
        "Attendee cannot create category",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                attendee.token,
                {
                    name: "Unauthorized Category",
                    quota: 10
                }
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 13: STAFF RESTRICTION
    // ====================================

    await t.test(
        "Staff cannot create category",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                staff.token,
                {
                    name: "Unauthorized Category",
                    quota: 10
                }
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 14: MISSING JWT
    // ====================================

    await t.test(
        "Category creation requires authentication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                undefined,
                {
                    name: "Guest Category",
                    quota: 10
                }
            );

            assert.equal(response.status, 401);
        }
    );

    // ====================================
    // TEST 15: INVALID EVENT ID
    // ====================================

    await t.test(
        "Invalid event ID is rejected",
        async () => {

            const response = await apiRequest(
                "/api/events/invalid/ticket-categories",
                "POST",
                organizer1.token,
                {
                    name: "Invalid Event Category",
                    quota: 10
                }
            );

            assert.equal(response.status, 400);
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
        "Failed to publish category test event"
    );

    // ====================================
    // TEST 16: CREATE AFTER PUBLICATION
    // ====================================

    await t.test(
        "Cannot create category after publication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/ticket-categories`,
                "POST",
                organizer1.token,
                {
                    name: "Late Category",
                    quota: 10
                }
            );

            assert.equal(response.status, 404);
        }
    );

});