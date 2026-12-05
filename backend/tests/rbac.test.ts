import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { pool } from "../src/database/database.js";

const BASE_URL = "http://localhost:3000";

const TEST_DATABASE = "crowdgate_test_db";

type UserRole = "ATTENDEE" | "STAFF" | "ORGANIZER";

interface TestUser {
    id: string;
    email: string;
    password: string;
    token: string;
}

// ======================================
// DATABASE SAFETY CHECK
// ======================================

async function assertTestDatabase(): Promise<void> {

    const result = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        result.rows[0]?.database_name,
        TEST_DATABASE,
        "Refusing to modify a non-test database"
    );

    const response = await fetch(
        `${BASE_URL}/api/test/database`
    );

    assert.equal(
        response.status,
        200,
        "The test API database endpoint is unavailable"
    );

    const data = await response.json() as {
        database: string;
    };

    assert.equal(
        data.database,
        TEST_DATABASE,
        "API server is not using the test database"
    );
}

// ======================================
// REGISTER TEST ACCOUNT
// ======================================

async function registerTestUser(
    role: UserRole
): Promise<TestUser> {

    const email =
        `rbac-${role.toLowerCase()}-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    const registerResponse = await fetch(
        `${BASE_URL}/api/auth/register`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                fullName: `RBAC ${role} Test`,
                email,
                password
            })
        }
    );

    assert.equal(
        registerResponse.status,
        201,
        `Registration failed for ${role}`
    );

    // Role changes are allowed here only
    // because this is an isolated test database.

    await assertTestDatabase();

    const updateResult = await pool.query<{
        id: string;
    }>(
        `
        UPDATE users
        SET role = $1
        WHERE email = $2
        RETURNING id
        `,
        [role, email]
    );

    const userId = updateResult.rows[0]?.id;

    assert.ok(userId, "Test user was not found");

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

    assert.equal(
        loginResponse.status,
        200,
        `Login failed for ${role}`
    );

    const loginData = await loginResponse.json() as {
        accessToken: string;
    };

    assert.equal(
        typeof loginData.accessToken,
        "string"
    );

    return {
        id: userId,
        email,
        password,
        token: loginData.accessToken
    };
}

// ======================================
// AUTHENTICATED REQUEST HELPER
// ======================================

async function authenticatedRequest(
    path: string,
    token: string,
    method: "GET" | "POST" = "GET",
    body?: object
): Promise<Response> {

    return fetch(`${BASE_URL}${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(body
                ? { "Content-Type": "application/json" }
                : {})
        },
        ...(body
            ? { body: JSON.stringify(body) }
            : {})
    });
}

// ======================================
// RBAC TEST SUITE
// ======================================

test("CrowdGate Role-Based Authorization", async (t) => {

    await assertTestDatabase();

    const attendee = await registerTestUser("ATTENDEE");

    const organizer = await registerTestUser("ORGANIZER");

    const staff = await registerTestUser("STAFF");

    // ----------------------------------
    // TEST 1: Attendee can access profile
    // ----------------------------------

    await t.test(
        "Attendee can access own profile",
        async () => {

            const response = await authenticatedRequest(
                "/api/auth/me",
                attendee.token
            );

            assert.equal(response.status, 200);
        }
    );

    // ----------------------------------
    // TEST 2: Attendee cannot manage events
    // ----------------------------------

    await t.test(
        "Attendee cannot access organizer events",
        async () => {

            const response = await authenticatedRequest(
                "/api/events/mine",
                attendee.token
            );

            assert.equal(response.status, 403);
        }
    );

    // ----------------------------------
    // TEST 3: Attendee cannot verify tickets
    // ----------------------------------

    await t.test(
        "Attendee cannot verify QR tickets",
        async () => {

            const response = await authenticatedRequest(
                "/api/tickets/verify",
                attendee.token,
                "POST",
                {}
            );

            assert.equal(response.status, 403);
        }
    );

    // ----------------------------------
    // TEST 4: Organizer can manage events
    // ----------------------------------

    await t.test(
        "Organizer can access own events",
        async () => {

            const response = await authenticatedRequest(
                "/api/events/mine",
                organizer.token
            );

            assert.equal(response.status, 200);
        }
    );

    // ----------------------------------
    // TEST 5: Organizer cannot scan tickets
    // ----------------------------------

    await t.test(
        "Organizer cannot verify QR tickets",
        async () => {

            const response = await authenticatedRequest(
                "/api/tickets/verify",
                organizer.token,
                "POST",
                {}
            );

            assert.equal(response.status, 403);
        }
    );

 // ----------------------------------
// TEST 6: Staff can reach verification
// ----------------------------------

await t.test(
    "Staff reaches QR request validation",
    async () => {

        const response = await authenticatedRequest(
            "/api/tickets/verify",
            staff.token,
            "POST",
            {}
        );

        const responseBody = await response.json();

        console.log(
            "\nSTAFF Verification Status:",
            response.status
        );

        console.log(
            "STAFF Verification Response:",
            JSON.stringify(responseBody, null, 2)
        );

        assert.equal(
            response.status,
            400,
            `Expected HTTP 400, received ${response.status}`
        );

    }
);

    // ----------------------------------
    // TEST 7: Staff cannot manage events
    // ----------------------------------

    await t.test(
        "Staff cannot access organizer events",
        async () => {

            const response = await authenticatedRequest(
                "/api/events/mine",
                staff.token
            );

            assert.equal(response.status, 403);
        }
    );

    // ----------------------------------
    // TEST 8: Missing JWT
    // ----------------------------------

    await t.test(
        "Organizer endpoint rejects missing JWT",
        async () => {

            const response = await fetch(
                `${BASE_URL}/api/events/mine`
            );

            assert.equal(response.status, 401);
        }
    );

    // ----------------------------------
    // TEST 9: Invalid JWT
    // ----------------------------------

    await t.test(
        "Organizer endpoint rejects invalid JWT",
        async () => {

            const response = await authenticatedRequest(
                "/api/events/mine",
                "invalid.jwt.token"
            );

            assert.equal(response.status, 401);
        }
    );

});