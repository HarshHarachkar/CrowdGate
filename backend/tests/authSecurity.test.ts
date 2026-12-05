import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import argon2 from "argon2";

import { pool } from "../src/database/database.js";

import {
    registerSchema,
    loginSchema
} from "../src/validators/auth.validator.js";

const BASE_URL = "http://localhost:3000";
const TEST_DATABASE = "crowdgate_test_db";

// ========================================
// DATABASE SAFETY
// ========================================

async function assertTestDatabase() {

    const result = await pool.query<{
        database_name: string;
    }>(
        "SELECT current_database() AS database_name"
    );

    assert.equal(
        result.rows[0]?.database_name,
        TEST_DATABASE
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
        TEST_DATABASE
    );
}

// ========================================
// TEST SUITE
// ========================================

test(
    "CrowdGate Authentication Security Tests",
    async (t) => {

        await assertTestDatabase();

        const email =
            `auth-security-${randomUUID()}@example.com`;

        const password =
            "SecurePassword123!";

        let userId = "";

        // ====================================
        // TEST 1: REGISTRATION
        // ====================================

        await t.test(
            "Secure registration succeeds",
            async () => {

                const response = await fetch(
                    `${BASE_URL}/api/auth/register`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type":
                                "application/json"
                        },
                        body: JSON.stringify({
                            fullName:
                                "Authentication Test User",
                            email,
                            password
                        })
                    }
                );

                assert.equal(response.status, 201);

                const data = await response.json();

                assert.equal(
                    data.user.role,
                    "ATTENDEE"
                );

                userId = String(data.user.id);
            }
        );

        // ====================================
        // TEST 2: PASSWORD HASHING
        // ====================================

        await t.test(
            "Password is stored using Argon2id",
            async () => {

                const result = await pool.query<{
                    password_hash: string;
                }>(
                    `
                    SELECT password_hash
                    FROM users
                    WHERE id = $1
                    `,
                    [userId]
                );

                const hash =
                    result.rows[0]?.password_hash;

                assert.ok(hash);

                assert.ok(
                    hash.startsWith("$argon2id$")
                );

                assert.equal(
                    await argon2.verify(hash, password),
                    true
                );
            }
        );

        // ====================================
        // TEST 3: PASSWORD NOT EXPOSED
        // ====================================

        await t.test(
            "Registration does not expose password hash",
            async () => {

                const response = await fetch(
                    `${BASE_URL}/api/auth/login`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type":
                                "application/json"
                        },
                        body: JSON.stringify({
                            email,
                            password
                        })
                    }
                );

                const body = await response.text();

                assert.equal(response.status, 200);

                assert.equal(
                    body.includes("password_hash"),
                    false
                );

                assert.equal(
                    body.includes(password),
                    false
                );
            }
        );

        // ====================================
        // TEST 4: SELF-ASSIGNED ORGANIZER
        // ====================================

        await t.test(
            "Registration rejects self-assigned ORGANIZER role",
            async () => {

                const response = await fetch(
                    `${BASE_URL}/api/auth/register`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type":
                                "application/json"
                        },
                        body: JSON.stringify({
                            fullName: "Fake Organizer",
                            email:
                                `fake-organizer-${randomUUID()}@example.com`,
                            password,
                            role: "ORGANIZER"
                        })
                    }
                );

                assert.equal(response.status, 400);
            }
        );

        // ====================================
        // TEST 5: SELF-ASSIGNED STAFF
        // ====================================

        await t.test(
            "Registration rejects self-assigned STAFF role",
            async () => {

                const response = await fetch(
                    `${BASE_URL}/api/auth/register`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type":
                                "application/json"
                        },
                        body: JSON.stringify({
                            fullName: "Fake Staff",
                            email:
                                `fake-staff-${randomUUID()}@example.com`,
                            password,
                            role: "STAFF"
                        })
                    }
                );

                assert.equal(response.status, 400);
            }
        );

        // ====================================
        // TEST 6: WRONG PASSWORD
        // ====================================

        await t.test(
            "Incorrect password returns HTTP 401",
            async () => {

                const response = await fetch(
                    `${BASE_URL}/api/auth/login`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type":
                                "application/json"
                        },
                        body: JSON.stringify({
                            email,
                            password: "WrongPassword123!"
                        })
                    }
                );

                assert.equal(response.status, 401);
            }
        );

        // ====================================
        // TEST 7: UNKNOWN EMAIL
        // ====================================

        await t.test(
            "Unknown email returns HTTP 401",
            async () => {

                const response = await fetch(
                    `${BASE_URL}/api/auth/login`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type":
                                "application/json"
                        },
                        body: JSON.stringify({
                            email:
                                `unknown-${randomUUID()}@example.com`,
                            password
                        })
                    }
                );

                assert.equal(response.status, 401);
            }
        );

        // ====================================
        // TEST 8: EMAIL ENUMERATION
        // ====================================

        await t.test(
            "Login failures use identical messages",
            async () => {

                async function login(
                    emailValue: string,
                    passwordValue: string
                ) {

                    const response = await fetch(
                        `${BASE_URL}/api/auth/login`,
                        {
                            method: "POST",
                            headers: {
                                "Content-Type":
                                    "application/json"
                            },
                            body: JSON.stringify({
                                email: emailValue,
                                password: passwordValue
                            })
                        }
                    );

                    return {
                        status: response.status,
                        body: await response.json()
                    };
                }

                const known = await login(
                    email,
                    "WrongPassword123!"
                );

                const unknown = await login(
                    `unknown-${randomUUID()}@example.com`,
                    password
                );

                assert.equal(known.status, 401);
                assert.equal(unknown.status, 401);

                assert.deepEqual(
                    known.body,
                    unknown.body
                );
            }
        );

        // ====================================
        // TEST 9: LONG LOGIN PASSWORD
        // ====================================

        await t.test(
            "Excessively long login password is rejected",
            () => {

                const result = loginSchema.safeParse({
                    email,
                    password: "A".repeat(129)
                });

                assert.equal(result.success, false);
            }
        );

        // ====================================
        // TEST 10: REGISTRATION PASSWORD LIMIT
        // ====================================

        await t.test(
            "Registration requires minimum password length",
            () => {

                const result = registerSchema.safeParse({
                    fullName: "Test User",
                    email,
                    password: "short"
                });

                assert.equal(result.success, false);
            }
        );

    }
);