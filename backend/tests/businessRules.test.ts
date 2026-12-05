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

interface ApiResponse {
    success: boolean;
    code?: string;
    message?: string;

    event?: {
        id: string;
        capacity: number;
        status: string;
    };

    category?: {
        id: string;
        quota: number;
    };
}

// ========================================
// DATABASE SAFETY
// ========================================

async function assertTestDatabase(): Promise<void> {

    const dbResult = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        dbResult.rows[0]?.database_name,
        TEST_DATABASE,
        "STOP: Direct DB is not the test database"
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
        "STOP: API server is not using test database"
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
    role: "ORGANIZER" | "ATTENDEE"
): Promise<TestUser> {

    await assertTestDatabase();

    const email =
        `business-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registration = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `Business ${role} Test`,
            email,
            password
        }
    );

    assert.equal(registration.status, 201);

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
// CREATE TEST EVENT
// ========================================

async function createEvent(
    organizerToken: string,
    capacity: number
): Promise<string> {

    const dates = futureEventDates();

    const response = await apiRequest(
        "/api/events",
        "POST",
        organizerToken,
        {
            title:
                `Business Rules ${randomUUID().slice(0, 8)}`,
            description:
                "Automated business rules testing",
            venue: "Mumbai Test Venue",
            startsAt: dates.startsAt,
            endsAt: dates.endsAt,
            capacity
        }
    );

    const data = await response.json() as ApiResponse;

    assert.equal(
        response.status,
        201,
        JSON.stringify(data)
    );

    assert.ok(data.event?.id);

    return String(data.event.id);
}

// ========================================
// CREATE CATEGORY
// ========================================

async function createCategory(
    eventId: string,
    organizerToken: string,
    name: string,
    quota: number
): Promise<Response> {

    return apiRequest(
        `/api/events/${eventId}/ticket-categories`,
        "POST",
        organizerToken,
        {
            name,
            quota
        }
    );
}

// ========================================
// GET EVENT CAPACITY FROM DATABASE
// ========================================

async function getEventCapacity(
    eventId: string
): Promise<number> {

    const result = await pool.query<{
        capacity: number;
    }>(
        `
        SELECT capacity
        FROM events
        WHERE id = $1
        `,
        [eventId]
    );

    assert.ok(result.rows[0]);

    return result.rows[0].capacity;
}

// ========================================
// MAIN TEST SUITE
// ========================================

test(
    "CrowdGate Business Rules Tests",
    async (t) => {

        await assertTestDatabase();

        // ====================================
        // CREATE TEST USERS
        // ====================================

        const organizer1 =
            await createTestUser("ORGANIZER");

        const organizer2 =
            await createTestUser("ORGANIZER");

        // ====================================
        // CREATE EVENT
        // ====================================

        const eventId = await createEvent(
            organizer1.token,
            500
        );

        // ====================================
        // CREATE TICKET CATEGORIES
        // ====================================

        const generalResponse = await createCategory(
            eventId,
            organizer1.token,
            "General Admission",
            300
        );

        assert.equal(generalResponse.status, 201);

        const vipResponse = await createCategory(
            eventId,
            organizer1.token,
            "VIP",
            100
        );

        assert.equal(vipResponse.status, 201);

        // Current allocation: 400
        // Current event capacity: 500

        // ====================================
        // TEST 1: CAPACITY CONFLICT
        // ====================================

        await t.test(
            "Capacity below allocated quotas is rejected",
            async () => {

                const response = await apiRequest(
                    `/api/events/${eventId}`,
                    "PATCH",
                    organizer1.token,
                    {
                        capacity: 300
                    }
                );

                const data =
                    await response.json() as ApiResponse;

                assert.equal(response.status, 409);

                assert.equal(
                    data.code,
                    "EVENT_CAPACITY_CONFLICT"
                );
            }
        );

        // ====================================
        // TEST 2: ROLLBACK
        // ====================================

        await t.test(
            "Failed capacity update preserves original capacity",
            async () => {

                const capacity =
                    await getEventCapacity(eventId);

                assert.equal(capacity, 500);
            }
        );

        // ====================================
        // TEST 3: EQUAL CAPACITY
        // ====================================

        await t.test(
            "Capacity equal to allocated quota is allowed",
            async () => {

                const response = await apiRequest(
                    `/api/events/${eventId}`,
                    "PATCH",
                    organizer1.token,
                    {
                        capacity: 400
                    }
                );

                assert.equal(response.status, 200);

                assert.equal(
                    await getEventCapacity(eventId),
                    400
                );
            }
        );

        // ====================================
        // TEST 4: INCREASE CAPACITY
        // ====================================

        await t.test(
            "Increasing event capacity is allowed",
            async () => {

                const response = await apiRequest(
                    `/api/events/${eventId}`,
                    "PATCH",
                    organizer1.token,
                    {
                        capacity: 600
                    }
                );

                assert.equal(response.status, 200);

                assert.equal(
                    await getEventCapacity(eventId),
                    600
                );
            }
        );

        // ====================================
        // TEST 5: CATEGORY QUOTA EXCEEDED
        // ====================================

        await t.test(
            "Category allocation cannot exceed event capacity",
            async () => {

                const response = await createCategory(
                    eventId,
                    organizer1.token,
                    "Excess Category",
                    250
                );

                assert.equal(response.status, 409);

                // 400 existing allocation + 250 > 600
            }
        );

        // ====================================
        // TEST 6: CONCURRENT OPERATIONS
        // ====================================

        await t.test(
            "Concurrent capacity and category changes remain consistent",
            async () => {

                // Create a separate event so that
                // this test has independent data.

                const concurrentEventId =
                    await createEvent(
                        organizer1.token,
                        100
                    );

                // Initial allocation = 40

                const initialCategory =
                    await createCategory(
                        concurrentEventId,
                        organizer1.token,
                        "Initial Category",
                        40
                    );

                assert.equal(
                    initialCategory.status,
                    201
                );

                // Race two operations:
                //
                // A: Reduce capacity to 50
                // B: Allocate another 30 tickets
                //
                // Both operations cannot succeed.
                // Either final state is valid.

                const [capacityResponse, categoryResponse] =
                    await Promise.all([
                        apiRequest(
                            `/api/events/${concurrentEventId}`,
                            "PATCH",
                            organizer1.token,
                            {
                                capacity: 50
                            }
                        ),

                        createCategory(
                            concurrentEventId,
                            organizer1.token,
                            "Concurrent Category",
                            30
                        )
                    ]);

                const statuses = [
                    capacityResponse.status,
                    categoryResponse.status
                ];

                assert.equal(
                    statuses.filter(
                        (status) => status === 200 ||
                            status === 201
                    ).length,
                    1
                );

                assert.equal(
                    statuses.filter(
                        (status) => status === 409
                    ).length,
                    1
                );

                // Verify database consistency.

                const result = await pool.query<{
                    capacity: number;
                    allocated: number;
                }>(
                    `
                    SELECT
                        e.capacity,

                        COALESCE(
                            SUM(tc.quota),
                            0
                        )::INTEGER AS allocated

                    FROM events e

                    LEFT JOIN ticket_categories tc
                        ON tc.event_id = e.id

                    WHERE e.id = $1

                    GROUP BY e.id, e.capacity
                    `,
                    [concurrentEventId]
                );

                const state = result.rows[0];

                assert.ok(state);

                assert.ok(
                    state.allocated <= state.capacity,
                    "Category allocation exceeded event capacity"
                );
            }
        );

        // ====================================
        // TEST 7: ORGANIZER OWNERSHIP
        // ====================================

        await t.test(
            "Another organizer cannot change capacity",
            async () => {

                const response = await apiRequest(
                    `/api/events/${eventId}`,
                    "PATCH",
                    organizer2.token,
                    {
                        capacity: 700
                    }
                );

                assert.equal(response.status, 404);
            }
        );

        // ====================================
        // TEST 8: PUBLISHED EVENT
        // ====================================

        await t.test(
            "Published event capacity cannot be changed",
            async () => {

                const publishResponse =
                    await apiRequest(
                        `/api/events/${eventId}/publish`,
                        "PATCH",
                        organizer1.token
                    );

                assert.equal(
                    publishResponse.status,
                    200
                );

                const updateResponse =
                    await apiRequest(
                        `/api/events/${eventId}`,
                        "PATCH",
                        organizer1.token,
                        {
                            capacity: 700
                        }
                    );

                assert.equal(
                    updateResponse.status,
                    409
                );
            }
        );

    }
);