import test from "node:test";

import assert from "node:assert/strict";

import {
    createRegisteredFixtureUser,
    validateCreatedUserId
} from "../src/database/testFixtureSetup.js";

import {
    buildFixtureOwnership
} from "../src/database/testFixtureOwnership.js";

import type {
    FixtureIdentity
} from "../src/database/testFixtureIdentity.js";

// ========================================
// TEST HELPERS
// ========================================

function mockRegistration(
    identity: FixtureIdentity,
    userId: string
) {
    return Promise.resolve(
        buildFixtureOwnership(
            identity,
            userId
        )
    );
}

// ========================================
// TEST SUITE
// ========================================

test(
    "CrowdGate Test Fixture Setup Tests",
    async (t) => {

        // ====================================
        // TEST 1
        // ====================================

        await t.test(
            "Valid PostgreSQL user ID is accepted",
            () => {

                assert.equal(
                    validateCreatedUserId("123"),
                    "123"
                );

                assert.equal(
                    validateCreatedUserId(456),
                    "456"
                );

                assert.equal(
                    validateCreatedUserId(789n),
                    "789"
                );
            }
        );

        // ====================================
        // TEST 2
        // ====================================

        await t.test(
            "Invalid PostgreSQL user ID is rejected",
            () => {

                for (const value of [
                    null,
                    undefined,
                    "abc",
                    "0",
                    -1,
                    1.5
                ]) {
                    assert.throws(
                        () => validateCreatedUserId(
                            value
                        )
                    );
                }
            }
        );

        // ====================================
        // TEST 3
        // ====================================

        await t.test(
            "Unique fixture email is supplied to user creation",
            async () => {

                let receivedEmail = "";

                const result =
                    await createRegisteredFixtureUser(
                        async (email) => {

                            receivedEmail = email;

                            return {
                                id: "101"
                            };
                        },
                        mockRegistration
                    );

                assert.equal(
                    receivedEmail,
                    result.identity.email
                );

                assert.match(
                    receivedEmail,
                    /^cg-fixture-/
                );
            }
        );

        // ====================================
        // TEST 4
        // ====================================

        await t.test(
            "Created user is registered with correct ID",
            async () => {

                const result =
                    await createRegisteredFixtureUser(
                        async () => ({
                            id: "202"
                        }),
                        mockRegistration
                    );

                assert.equal(
                    result.user.id,
                    "202"
                );

                assert.equal(
                    result.ownership.userId,
                    "202"
                );

                assert.equal(
                    result.ownership.email,
                    result.identity.email
                );
            }
        );

        // ====================================
        // TEST 5
        // ====================================

        await t.test(
            "Registration happens after user creation",
            async () => {

                const operations: string[] = [];

                await createRegisteredFixtureUser(
                    async () => {

                        operations.push(
                            "CREATE_USER"
                        );

                        return {
                            id: "303"
                        };
                    },
                    async (identity, userId) => {

                        operations.push(
                            "REGISTER_OWNERSHIP"
                        );

                        return buildFixtureOwnership(
                            identity,
                            userId
                        );
                    }
                );

                assert.deepEqual(
                    operations,
                    [
                        "CREATE_USER",
                        "REGISTER_OWNERSHIP"
                    ]
                );
            }
        );

        // ====================================
        // TEST 6
        // ====================================

        await t.test(
            "Failed user creation prevents registration",
            async () => {

                let registrationCalled = false;

                await assert.rejects(
                    createRegisteredFixtureUser(
                        async () => {

                            throw new Error(
                                "User creation failed"
                            );

                        },
                        async (identity, userId) => {

                            registrationCalled = true;

                            return buildFixtureOwnership(
                                identity,
                                userId
                            );
                        }
                    ),
                    /User creation failed/
                );

                assert.equal(
                    registrationCalled,
                    false
                );
            }
        );

        // ====================================
        // TEST 7
        // ====================================

        await t.test(
            "Registration failure is reported",
            async () => {

                await assert.rejects(
                    createRegisteredFixtureUser(
                        async () => ({
                            id: "404"
                        }),
                        async () => {

                            throw new Error(
                                "Ownership registration failed"
                            );

                        }
                    ),
                    /Ownership registration failed/
                );
            }
        );

        // ====================================
        // TEST 8
        // ====================================

        await t.test(
            "Fixture result contains ownership metadata",
            async () => {

                const result =
                    await createRegisteredFixtureUser(
                        async () => ({
                            id: "505"
                        }),
                        mockRegistration
                    );

                assert.equal(
                    result.ownership.version,
                    1
                );

                assert.equal(
                    result.ownership.database,
                    "crowdgate_test_db"
                );

                assert.equal(
                    result.ownership.source,
                    "automated-test"
                );

                assert.equal(
                    result.ownership.fixtureId,
                    result.identity.fixtureId
                );
            }
        );

    }
);