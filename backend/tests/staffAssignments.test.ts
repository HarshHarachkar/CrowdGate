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
    email: string;
    token: string;
}

interface StaffAssignment {
    id: string;
    staff_id: string;
    event_id: string;
    gate_id: string;
    is_active: boolean;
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
        is_active: boolean;
    };

    assignment?: StaffAssignment;

    assignments?: StaffAssignment[];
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
        "STOP: PostgreSQL is not using test database"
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
        `stafftest-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    // REGISTER

    const registerResponse = await apiRequest(
        "/api/auth/register",
        "POST",
        undefined,
        {
            fullName: `CrowdGate ${role} Test`,
            email,
            password
        }
    );

    assert.equal(
        registerResponse.status,
        201,
        `Registration failed for ${role}`
    );

    // PROMOTE TEST USER IN TEST DATABASE ONLY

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

    assert.ok(
        userId,
        `User creation failed for ${role}`
    );

    // LOGIN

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
        email,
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
// TEST SUITE
// ========================================

test("CrowdGate Staff Assignment Tests", async (t) => {

    await assertTestDatabase();

    // ====================================
    // CREATE TEST ACCOUNTS
    // ====================================

    const organizer1 =
        await createTestUser("ORGANIZER");

    const organizer2 =
        await createTestUser("ORGANIZER");

    const staff =
        await createTestUser("STAFF");

    const attendee =
        await createTestUser("ATTENDEE");

    // ====================================
    // CREATE TEST EVENT
    // ====================================

    const dates = futureEventDates();

    const eventResponse = await apiRequest(
        "/api/events",
        "POST",
        organizer1.token,
        {
            title:
                `Staff Testing Event ${randomUUID().slice(0, 8)}`,

            description:
                "Automated staff assignment testing",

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
    // CREATE TEST GATE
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

    let assignmentId = "";

    // ====================================
    // TEST 1: ASSIGN STAFF
    // ====================================

    await t.test(
        "Organizer can assign staff to gate",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                organizer1.token,
                {
                    staffId: staff.id,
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

            assert.ok(data.assignment?.id);

            assignmentId =
                String(data.assignment.id);

            assert.equal(
                String(data.assignment.staff_id),
                staff.id
            );

            assert.equal(
                String(data.assignment.gate_id),
                gateId
            );
        }
    );

    // ====================================
    // TEST 2: DEFAULT ACTIVE STATUS
    // ====================================

    await t.test(
        "New assignment is active by default",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(response.status, 200);

            const assignment =
                data.assignments?.find(
                    (item) =>
                        String(item.id) === assignmentId
                );

            assert.ok(assignment);

            assert.equal(
                assignment.is_active,
                true
            );
        }
    );

    // ====================================
    // TEST 3: LIST ASSIGNMENTS
    // ====================================

    await t.test(
        "Organizer can list staff assignments",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "GET",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(response.status, 200);

            assert.ok(
                Array.isArray(data.assignments)
            );

            assert.ok(
                data.assignments.some(
                    (item) =>
                        String(item.id) === assignmentId
                )
            );
        }
    );

    // ====================================
    // TEST 4: DEACTIVATE ASSIGNMENT
    // ====================================

    await t.test(
        "Organizer can deactivate assignment",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments/${assignmentId}/deactivate`,
                "PATCH",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(
                response.status,
                200,
                JSON.stringify(data)
            );

            assert.equal(
                data.assignment?.is_active,
                false
            );
        }
    );

    // ====================================
    // TEST 5: REACTIVATE ASSIGNMENT
    // ====================================

    await t.test(
        "Organizer can reactivate assignment",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments/${assignmentId}/reactivate`,
                "PATCH",
                organizer1.token
            );

            const data =
                await response.json() as ApiResponse;

            assert.equal(
                response.status,
                200,
                JSON.stringify(data)
            );

            assert.equal(
                data.assignment?.is_active,
                true
            );
        }
    );

    // ====================================
    // TEST 6: OWNERSHIP SECURITY
    // ====================================

    await t.test(
        "Another organizer cannot deactivate assignment",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments/${assignmentId}/deactivate`,
                "PATCH",
                organizer2.token
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 7: ATTENDEE RESTRICTION
    // ====================================

    await t.test(
        "Attendee cannot assign staff",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                attendee.token,
                {
                    staffId: staff.id,
                    gateId
                }
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 8: STAFF RESTRICTION
    // ====================================

    await t.test(
        "Staff cannot manage assignments",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                staff.token,
                {
                    staffId: staff.id,
                    gateId
                }
            );

            assert.equal(response.status, 403);
        }
    );

    // ====================================
    // TEST 9: WRONG USER ROLE
    // ====================================

    await t.test(
        "Attendee cannot be assigned as staff",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                organizer1.token,
                {
                    staffId: attendee.id,
                    gateId
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 10: NONEXISTENT STAFF
    // ====================================

    await t.test(
        "Nonexistent staff cannot be assigned",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                organizer1.token,
                {
                    staffId: "9223372036854775807",
                    gateId
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 11: NONEXISTENT GATE
    // ====================================

    await t.test(
        "Cannot assign staff to nonexistent gate",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                organizer1.token,
                {
                    staffId: staff.id,
                    gateId: "9223372036854775807"
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 12: DUPLICATE ASSIGNMENT
    // ====================================

    await t.test(
        "Duplicate staff assignment is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                organizer1.token,
                {
                    staffId: staff.id,
                    gateId
                }
            );

            assert.equal(
                response.status,
                409,
                "Duplicate assignment should be rejected"
            );
        }
    );

    // ====================================
    // TEST 13: INVALID STAFF ID
    // ====================================

    await t.test(
        "Invalid staff ID is rejected",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                organizer1.token,
                {
                    staffId: "invalid",
                    gateId
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 14: INVALID EVENT ID
    // ====================================

    await t.test(
        "Invalid event ID is rejected",
        async () => {

            const response = await apiRequest(
                "/api/events/invalid/staff-assignments",
                "POST",
                organizer1.token,
                {
                    staffId: staff.id,
                    gateId
                }
            );

            assert.equal(response.status, 400);
        }
    );

    // ====================================
    // TEST 15: MISSING JWT
    // ====================================

    await t.test(
        "Staff assignment requires authentication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                undefined,
                {
                    staffId: staff.id,
                    gateId
                }
            );

            assert.equal(response.status, 401);
        }
    );

    // ====================================
    // TEST 16: INACTIVE GATE
    // ====================================

    await t.test(
        "Cannot assign staff to inactive gate",
        async () => {

            // Create another STAFF account so the
            // request is not a duplicate assignment.

            const staff2 =
                await createTestUser("STAFF");

            const deactivateGate = await apiRequest(
                `/api/events/${eventId}/gates/${gateId}/status`,
                "PATCH",
                organizer1.token,
                {
                    isActive: false
                }
            );

            assert.equal(
                deactivateGate.status,
                200
            );

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                organizer1.token,
                {
                    staffId: staff2.id,
                    gateId
                }
            );

            assert.equal(response.status, 404);

            // Restore gate for subsequent tests.

            const reactivateGate = await apiRequest(
                `/api/events/${eventId}/gates/${gateId}/status`,
                "PATCH",
                organizer1.token,
                {
                    isActive: true
                }
            );

            assert.equal(
                reactivateGate.status,
                200
            );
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
    // TEST 17: ASSIGN AFTER PUBLICATION
    // ====================================

    await t.test(
        "Cannot assign staff after publication",
        async () => {

            const staff3 =
                await createTestUser("STAFF");

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments`,
                "POST",
                organizer1.token,
                {
                    staffId: staff3.id,
                    gateId
                }
            );

            assert.equal(response.status, 404);
        }
    );

    // ====================================
    // TEST 18: DEACTIVATE AFTER PUBLISH
    // ====================================

    await t.test(
        "Cannot deactivate assignment after publication",
        async () => {

            const response = await apiRequest(
                `/api/events/${eventId}/staff-assignments/${assignmentId}/deactivate`,
                "PATCH",
                organizer1.token
            );

            assert.equal(response.status, 404);
        }
    );

});