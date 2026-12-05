import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const BASE_URL = "http://localhost:3000";

test("CrowdGate Authentication Tests", async (t) => {

    const email = `test-${randomUUID()}@example.com`;

    const password = "TestPassword123!";

    let accessToken = "";

    // -----------------------------------
    // TEST 1: Register a valid attendee
    // -----------------------------------

    await t.test("Register valid attendee", async () => {

        const response = await fetch(
            `${BASE_URL}/api/auth/register`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    fullName: "Automated Test User",
                    email,
                    password
                })
            }
        );

        const data = await response.json();

        assert.equal(response.status, 201);
        assert.equal(data.success, true);

    });

    // -----------------------------------
    // TEST 2: Reject duplicate email
    // -----------------------------------

    await t.test("Reject duplicate email", async () => {

        const response = await fetch(
            `${BASE_URL}/api/auth/register`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    fullName: "Duplicate User",
                    email,
                    password
                })
            }
        );

        assert.equal(response.status, 409);

    });

    // -----------------------------------
    // TEST 3: Reject invalid email
    // -----------------------------------

    await t.test("Reject invalid email", async () => {

        const response = await fetch(
            `${BASE_URL}/api/auth/register`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    fullName: "Invalid Email User",
                    email: "invalid-email",
                    password
                })
            }
        );

        assert.equal(response.status, 400);

    });

    // -----------------------------------
    // TEST 4: Login successfully
    // -----------------------------------

    await t.test("Login with correct credentials", async () => {

        const response = await fetch(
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

        const data = await response.json();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);

        assert.equal(
            typeof data.accessToken,
            "string"
        );

        accessToken = data.accessToken;

    });

    // -----------------------------------
    // TEST 5: Reject wrong password
    // -----------------------------------

    await t.test("Reject incorrect password", async () => {

        const response = await fetch(
            `${BASE_URL}/api/auth/login`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email,
                    password: "WrongPassword123!"
                })
            }
        );

        assert.equal(response.status, 401);

    });

    // -----------------------------------
    // TEST 6: Retrieve authenticated user
    // -----------------------------------

    await t.test("Access profile with JWT", async () => {

        const response = await fetch(
            `${BASE_URL}/api/auth/me`,
            {
                headers: {
                    Authorization:
                        `Bearer ${accessToken}`
                }
            }
        );

        const data = await response.json();

        assert.equal(response.status, 200);
        assert.equal(data.success, true);

    });

    // -----------------------------------
    // TEST 7: Reject missing JWT
    // -----------------------------------

    await t.test("Reject missing JWT", async () => {

        const response = await fetch(
            `${BASE_URL}/api/auth/me`
        );

        assert.equal(response.status, 401);

    });

    // -----------------------------------
    // TEST 8: Prevent role escalation
    // -----------------------------------

    await t.test("Reject public role assignment", async () => {

        const response = await fetch(
            `${BASE_URL}/api/auth/register`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    fullName: "Unauthorized Organizer",
                    email: `role-${randomUUID()}@example.com`,
                    password,
                    role: "ORGANIZER"
                })
            }
        );

        assert.equal(response.status, 400);

    });

});