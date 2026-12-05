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

interface TestOrganizer {
    id: string;
    email: string;
    token: string;
}

interface EventResponse {
    success: boolean;
    message?: string;
    event?: {
        id: string;
        title: string;
        status: string;
        venue: string;
    };
    events?: Array<{
        id: string;
        title: string;
        status: string;
    }>;
}

// ========================================
// DATABASE SAFETY CHECK
// ========================================

async function assertTestDatabase(): Promise<void> {

    // Verify direct PostgreSQL connection.

    const result = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        result.rows[0]?.database_name,
        TEST_DATABASE,
        "STOP: Direct connection is not using test DB"
    );

    // Verify Express server database.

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
// CREATE TEST ORGANIZER
// ========================================

async function createTestOrganizer(): Promise<TestOrganizer> {

    const email =
        `event-organizer-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    // Step 1: Register user.

    const registerResponse = await fetch(
        `${BASE_URL}/api/auth/register`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                fullName: "Event Test Organizer",
                email,
                password
            })
        }
    );

    assert.equal(registerResponse.status, 201);

    // Step 2: Promote only this test user.

    await assertTestDatabase();

    const updateResult = await pool.query<{
        id: string;
    }>(
        `
        UPDATE users
        SET role = 'ORGANIZER'
        WHERE email = $1
          AND role = 'ATTENDEE'
        RETURNING id
        `,
        [email]
    );

    const organizerId = updateResult.rows[0]?.id;

    assert.ok(
        organizerId,
        "Unable to create test organizer"
    );

    // Step 3: Login as organizer.

    const loginResponse = await fetch(
        `${BASE_URL}/api/auth/login`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email,
                password
            })
        }
    );

    assert.equal(loginResponse.status, 200);

    const loginData = await loginResponse.json() as {
        accessToken: string;
    };

    assert.ok(loginData.accessToken);

    return {
        id: organizerId,
        email,
        token: loginData.accessToken
    };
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
// GENERATE FUTURE EVENT DATES
// ========================================

function getFutureEventDates() {

    const start = new Date();

    // Schedule the event 30 days ahead.

    start.setDate(start.getDate() + 30);

    const end = new Date(
        start.getTime() + 4 * 60 * 60 * 1000
    );

    return {
        startsAt: start.toISOString(),
        endsAt: end.toISOString()
    };
}

// ========================================
// EVENT MANAGEMENT TESTS
// ========================================

test("CrowdGate Event Management Tests", async (t) => {

    await assertTestDatabase();

    // Two organizers for ownership testing.

    const organizer1 = await createTestOrganizer();

    const organizer2 = await createTestOrganizer();

    const dates = getFutureEventDates();

    const eventTitle =
        `CrowdGate Test Event ${randomUUID().slice(0, 8)}`;

    let eventId = "";

    // ====================================
    // TEST 1: CREATE EVENT
    // ====================================

    await t.test(
        "Organizer can create an event",
        async () => {

            const response = await apiRequest(
                "/api/events",
                "POST",
                organizer1.token,
                {
                    title: eventTitle,
                    description:
                        "Automated CrowdGate event test",
                    venue: "Mumbai Test Venue",
                    startsAt: dates.startsAt,
                    endsAt: dates.endsAt,
                    capacity: 500
                }
            );

            const data =
                await response.json() as EventResponse;

            assert.equal(
                response.status,
                201,
                JSON.stringify(data)
            );

            assert.equal(data.success, true);

            assert.ok(data.event?.id);

            eventId = String(data.event.id);

            console.log(
                "Created Test Event ID:",
                eventId
            );
        }
    );

    // ====================================
    // TEST 2: DRAFT STATUS
    // ====================================

    await t.test(
        "New event starts as DRAFT",
        async () => {

            const response = await apiRequest(
                "/api/events/mine",
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as EventResponse;

            assert.equal(response.status, 200);

            const event = data.events?.find(
                (item) => String(item.id) === eventId
            );

            assert.ok(event);

            assert.equal(event.status, "DRAFT");
        }
    );

    // ====================================
    // TEST 3: ORGANIZER EVENT LIST
    // ====================================

    await t.test(
        "Organizer can retrieve own events",
        async () => {

            const response = await apiRequest(
                "/api/events/mine",
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as EventResponse;

            assert.equal(response.status, 200);

            assert.ok(
                Array.isArray(data.events)
            );

            assert.ok(
                data.events.some(
                    (item) => String(item.id) === eventId
                )
            );
        }
    );

    // ====================================
    // TEST 4: UPDATE DRAFT
    // ====================================

    await t.test(
        "Organizer can update draft event",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}`,
                "PATCH",
                organizer1.token,
                {
                    title: "Updated CrowdGate Test Event",
                    venue: "Updated Mumbai Venue"
                }
            );

            const data =
                await response.json() as EventResponse;

            assert.equal(
                response.status,
                200,
                JSON.stringify(data)
            );

            assert.equal(
                data.event?.title,
                "Updated CrowdGate Test Event"
            );
        }
    );

    // ====================================
    // TEST 5: EVENT OWNERSHIP
    // ====================================

    await t.test(
        "Another organizer cannot update event",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}`,
                "PATCH",
                organizer2.token,
                {
                    title: "Unauthorized Event Update"
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 6: PUBLISH EVENT
    // ====================================

    await t.test(
        "Organizer can publish event",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/publish`,
                "PATCH",
                organizer1.token
            );

            const data =
                await response.json() as EventResponse;

            assert.equal(
                response.status,
                200,
                JSON.stringify(data)
            );

            assert.equal(
                data.event?.status,
                "PUBLISHED"
            );
        }
    );

    // ====================================
    // TEST 7: PUBLIC EVENT DETAILS
    // ====================================

    await t.test(
        "Public can retrieve published event",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}`,
                "GET"
            );

            const data =
                await response.json() as EventResponse;

            assert.equal(response.status, 200);

            assert.equal(
                String(data.event?.id),
                eventId
            );
        }
    );

    // ====================================
    // TEST 8: EDIT PUBLISHED EVENT
    // ====================================

    await t.test(
        "Published event cannot be edited",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}`,
                "PATCH",
                organizer1.token,
                {
                    title: "Should Not Be Updated"
                }
            );

            assert.equal(response.status, 409);
        }
    );

    // ====================================
    // TEST 9: CANCEL EVENT
    // ====================================

    await t.test(
        "Organizer can cancel event",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/cancel`,
                "PATCH",
                organizer1.token
            );

            const data =
                await response.json() as EventResponse;

            assert.equal(
                response.status,
                200,
                JSON.stringify(data)
            );

            assert.equal(
                data.event?.status,
                "CANCELLED"
            );
        }
    );

    // ====================================
    // TEST 10: CANCELLED EVENT VISIBILITY
    // ====================================

    await t.test(
        "Cancelled event is not publicly accessible",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}`,
                "GET"
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 11: INVALID EVENT DATA
    // ====================================

    await t.test(
        "Invalid event data is rejected",
        async () => {

            const response = await apiRequest(
                "/api/events",
                "POST",
                organizer1.token,
                {
                    title: "AB",
                    venue: "XY",
                    startsAt: dates.endsAt,
                    endsAt: dates.startsAt,
                    capacity: -50
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 12: INVALID EVENT ID
    // ====================================

    await t.test(
        "Invalid event ID is rejected",
        async () => {

            const response = await apiRequest(
                "/api/events/not-a-number",
                "GET"
            );

            assert.equal(response.status, 400);
        }
    );

});