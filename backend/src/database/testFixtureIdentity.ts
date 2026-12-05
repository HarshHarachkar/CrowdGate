import { randomUUID } from "node:crypto";

import type {
    FixtureManifest,
    TestFixture
} from "./testCleanupPlanner.js";

import {
    validateFixtureManifest
} from "./testCleanupPlanner.js";

// ========================================
// CONFIGURATION
// ========================================

const FIXTURE_EMAIL_PATTERN =
    /^cg-fixture-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}@example\.com$/;

// ========================================
// TYPES
// ========================================

export interface FixtureIdentity {
    fixtureId: string;
    email: string;
    source: "automated-test";
}

// ========================================
// GENERATE UNIQUE FIXTURE IDENTITY
// ========================================

export function createFixtureIdentity():
    FixtureIdentity {

    const fixtureId = randomUUID();

    return {
        fixtureId,
        email: `cg-fixture-${fixtureId}@example.com`,
        source: "automated-test"
    };
}

// ========================================
// VALIDATE FIXTURE EMAIL
// ========================================

export function isValidFixtureEmail(
    email: unknown
): boolean {

    return (
        typeof email === "string" &&
        FIXTURE_EMAIL_PATTERN.test(email)
    );
}

// ========================================
// REGISTER FIXTURE IN MEMORY
// ========================================

// This function does not write files,
// create users, or modify PostgreSQL.
//
// Call it only in the test setup flow
// after that flow has successfully
// created the corresponding user.

export function registerFixture(
    manifest: FixtureManifest,
    identity: FixtureIdentity
): FixtureManifest {

    const validated =
        validateFixtureManifest(manifest);

    if (
        !isValidFixtureEmail(identity.email)
    ) {
        throw new Error(
            "Invalid automated fixture email"
        );
    }

    if (
        identity.source !== "automated-test"
    ) {
        throw new Error(
            "Invalid fixture source"
        );
    }

    // Ensure the supplied UUID matches
    // the UUID embedded in the email.

    const expectedEmail =
        `cg-fixture-${identity.fixtureId}@example.com`;

    if (
        identity.email !== expectedEmail
    ) {
        throw new Error(
            "Fixture identity mismatch"
        );
    }

    const duplicate =
        validated.fixtures.some(
            (fixture) =>
                fixture.email === identity.email
        );

    if (duplicate) {
        throw new Error(
            "Fixture already registered"
        );
    }

    const newFixture: TestFixture = {
        email: identity.email,
        source: "automated-test"
    };

    return validateFixtureManifest({
        version: validated.version,
        database: validated.database,
        fixtures: [
            ...validated.fixtures,
            newFixture
        ]
    });
}

// ========================================
// CHECK FIXTURE REGISTRATION
// ========================================

export function isFixtureRegistered(
    manifest: FixtureManifest,
    email: string
): boolean {

    const validated =
        validateFixtureManifest(manifest);

    return validated.fixtures.some(
        (fixture) =>
            fixture.email === email
    );
}

// ========================================
// CREATE EMPTY MANIFEST
// ========================================

export function createEmptyFixtureManifest():
    FixtureManifest {

    return {
        version: 1,
        database: "crowdgate_test_db",
        fixtures: []
    };
}