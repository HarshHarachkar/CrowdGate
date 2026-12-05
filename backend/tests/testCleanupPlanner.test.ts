import test from "node:test";

import assert from "node:assert/strict";

import {
    validateFixtureManifest
} from "../src/database/testCleanupPlanner.js";

const validEmail =
    "cg-fixture-12345678-1234-1234-1234-123456789abc@example.com";

function validManifest() {

    return {
        version: 1,
        database: "crowdgate_test_db",
        fixtures: [
            {
                email: validEmail,
                source: "automated-test"
            }
        ]
    };
}

test(
    "CrowdGate Test Cleanup Planner Tests",
    async (t) => {

        await t.test(
            "Valid fixture manifest is accepted",
            () => {

                const result =
                    validateFixtureManifest(
                        validManifest()
                    );

                assert.equal(
                    result.fixtures.length,
                    1
                );
            }
        );

        await t.test(
            "Empty fixture manifest is accepted",
            () => {

                const result =
                    validateFixtureManifest({
                        version: 1,
                        database:
                            "crowdgate_test_db",
                        fixtures: []
                    });

                assert.equal(
                    result.fixtures.length,
                    0
                );
            }
        );

        await t.test(
            "Development database is rejected",
            () => {

                assert.throws(
                    () =>
                        validateFixtureManifest({
                            ...validManifest(),
                            database:
                                "crowdgate_db"
                        }),
                    /database mismatch/
                );
            }
        );

        await t.test(
            "Unsupported version is rejected",
            () => {

                assert.throws(
                    () =>
                        validateFixtureManifest({
                            ...validManifest(),
                            version: 2
                        }),
                    /Unsupported/
                );
            }
        );

        await t.test(
            "Invalid fixture source is rejected",
            () => {

                assert.throws(
                    () =>
                        validateFixtureManifest({
                            ...validManifest(),
                            fixtures: [
                                {
                                    email: validEmail,
                                    source: "manual"
                                }
                            ]
                        }),
                    /source/
                );
            }
        );

        await t.test(
            "Arbitrary emails are rejected",
            () => {

                assert.throws(
                    () =>
                        validateFixtureManifest({
                            ...validManifest(),
                            fixtures: [
                                {
                                    email:
                                        "user@gmail.com",
                                    source:
                                        "automated-test"
                                }
                            ]
                        }),
                    /Invalid test fixture email/
                );
            }
        );

        await t.test(
            "Duplicate fixture emails are rejected",
            () => {

                assert.throws(
                    () =>
                        validateFixtureManifest({
                            ...validManifest(),
                            fixtures: [
                                {
                                    email: validEmail,
                                    source:
                                        "automated-test"
                                },
                                {
                                    email: validEmail,
                                    source:
                                        "automated-test"
                                }
                            ]
                        }),
                    /Duplicate/
                );
            }
        );

        await t.test(
            "Malformed manifest is rejected",
            () => {

                assert.throws(
                    () =>
                        validateFixtureManifest(
                            null
                        ),
                    /Invalid fixture manifest/
                );
            }
        );

        await t.test(
            "Manifest requires fixtures array",
            () => {

                assert.throws(
                    () =>
                        validateFixtureManifest({
                            version: 1,
                            database:
                                "crowdgate_test_db"
                        }),
                    /fixtures array/
                );
            }
        );

    }
);