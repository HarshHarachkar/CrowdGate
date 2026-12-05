import test from "node:test";

import assert from "node:assert/strict";

import {
    createFixtureIdentity,
    isValidFixtureEmail,
    registerFixture,
    isFixtureRegistered,
    createEmptyFixtureManifest
} from "../src/database/testFixtureIdentity.js";

test(
    "CrowdGate Test Fixture Identity Tests",
    async (t) => {

        await t.test(
            "Unique fixture identity is generated",
            () => {

                const identity =
                    createFixtureIdentity();

                assert.ok(identity.fixtureId);

                assert.equal(
                    identity.source,
                    "automated-test"
                );

                assert.equal(
                    isValidFixtureEmail(
                        identity.email
                    ),
                    true
                );
            }
        );

        await t.test(
            "Two fixtures receive different identities",
            () => {

                const first =
                    createFixtureIdentity();

                const second =
                    createFixtureIdentity();

                assert.notEqual(
                    first.fixtureId,
                    second.fixtureId
                );

                assert.notEqual(
                    first.email,
                    second.email
                );
            }
        );

        await t.test(
            "Valid fixture email is accepted",
            () => {

                const identity =
                    createFixtureIdentity();

                assert.equal(
                    isValidFixtureEmail(
                        identity.email
                    ),
                    true
                );
            }
        );

        await t.test(
            "Normal user email is rejected",
            () => {

                assert.equal(
                    isValidFixtureEmail(
                        "normaluser@gmail.com"
                    ),
                    false
                );
            }
        );

        await t.test(
            "Fixture can be registered",
            () => {

                const manifest =
                    createEmptyFixtureManifest();

                const identity =
                    createFixtureIdentity();

                const updated =
                    registerFixture(
                        manifest,
                        identity
                    );

                assert.equal(
                    updated.fixtures.length,
                    1
                );

                assert.equal(
                    updated.fixtures[0].email,
                    identity.email
                );

                assert.equal(
                    manifest.fixtures.length,
                    0
                );
            }
        );

        await t.test(
            "Duplicate registration is rejected",
            () => {

                const identity =
                    createFixtureIdentity();

                const manifest =
                    registerFixture(
                        createEmptyFixtureManifest(),
                        identity
                    );

                assert.throws(
                    () => registerFixture(
                        manifest,
                        identity
                    ),
                    /already registered/
                );
            }
        );

        await t.test(
            "Registered fixture can be identified",
            () => {

                const identity =
                    createFixtureIdentity();

                const manifest =
                    registerFixture(
                        createEmptyFixtureManifest(),
                        identity
                    );

                assert.equal(
                    isFixtureRegistered(
                        manifest,
                        identity.email
                    ),
                    true
                );
            }
        );

        await t.test(
            "Unregistered fixture is not selected",
            () => {

                const identity =
                    createFixtureIdentity();

                assert.equal(
                    isFixtureRegistered(
                        createEmptyFixtureManifest(),
                        identity.email
                    ),
                    false
                );
            }
        );

        await t.test(
            "Mismatched fixture identity is rejected",
            () => {

                const identity =
                    createFixtureIdentity();

                const modified = {
                    ...identity,
                    fixtureId:
                        "00000000-0000-4000-8000-000000000000"
                };

                assert.throws(
                    () => registerFixture(
                        createEmptyFixtureManifest(),
                        modified
                    ),
                    /identity mismatch/
                );
            }
        );

    }
);