import test from "node:test";

import assert from "node:assert/strict";

import {
    createFixtureIdentity
} from "../src/database/testFixtureIdentity.js";

import {
    buildFixtureOwnership,
    validateFixtureOwnership
} from "../src/database/testFixtureOwnership.js";

// ========================================
// TEST FIXTURES
// ========================================

function validRecord() {

    const identity = createFixtureIdentity();

    return buildFixtureOwnership(
        identity,
        "12345"
    );
}

// ========================================
// TEST SUITE
// ========================================

test(
    "CrowdGate Fixture Ownership Tests",
    async (t) => {

        await t.test(
            "Valid ownership record is created",
            () => {

                const record = validRecord();

                assert.equal(record.version, 1);
                assert.equal(record.userId, "12345");

                assert.equal(
                    record.database,
                    "crowdgate_test_db"
                );
            }
        );

        await t.test(
            "Ownership contains fixture UUID",
            () => {

                const record = validRecord();

                assert.ok(record.fixtureId);

                assert.ok(
                    record.email.includes(
                        record.fixtureId
                    )
                );
            }
        );

        await t.test(
            "Ownership contains registration timestamp",
            () => {

                const record = validRecord();

                assert.ok(
                    Number.isFinite(
                        Date.parse(record.registeredAt)
                    )
                );
            }
        );

        await t.test(
            "Invalid user ID is rejected",
            () => {

                const identity =
                    createFixtureIdentity();

                assert.throws(
                    () => buildFixtureOwnership(
                        identity,
                        "not-a-number"
                    ),
                    /Invalid database user ID/
                );
            }
        );

        await t.test(
            "Development database is rejected",
            () => {

                const record = {
                    ...validRecord(),
                    database: "crowdgate_db"
                };

                assert.throws(
                    () => validateFixtureOwnership(
                        record
                    ),
                    /database mismatch/
                );
            }
        );

        await t.test(
            "Mismatched email is rejected",
            () => {

                const record = {
                    ...validRecord(),
                    email:
                        "cg-fixture-00000000-0000-4000-8000-000000000000@example.com"
                };

                assert.throws(
                    () => validateFixtureOwnership(
                        record
                    ),
                    /identity mismatch/
                );
            }
        );

        await t.test(
            "Invalid fixture source is rejected",
            () => {

                const record = {
                    ...validRecord(),
                    source: "manual"
                };

                assert.throws(
                    () => validateFixtureOwnership(
                        record
                    ),
                    /Invalid fixture source/
                );
            }
        );

        await t.test(
            "Malformed ownership record is rejected",
            () => {

                assert.throws(
                    () => validateFixtureOwnership(
                        null
                    ),
                    /Invalid fixture ownership/
                );
            }
        );

    }
);