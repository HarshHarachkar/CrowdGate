import {
    createFixtureIdentity
} from "./testFixtureIdentity.js";

import type {
    FixtureIdentity
} from "./testFixtureIdentity.js";

import {
    registerCreatedFixtureUser
} from "./testFixtureOwnership.js";

import type {
    FixtureOwnershipRecord
} from "./testFixtureOwnership.js";

// ========================================
// CROWDGATE TEST FIXTURE SETUP
// ========================================

// This helper connects:
//
// 1. Fixture identity generation
// 2. Test user creation
// 3. Persistent ownership registration
//
// It does NOT delete database records.

// ========================================
// TYPES
// ========================================

export interface CreatedFixtureUser {
    id: string | number | bigint;
}

export interface RegisteredFixtureResult<
    T extends CreatedFixtureUser
> {
    identity: FixtureIdentity;
    user: T;
    ownership: FixtureOwnershipRecord;
}

export type CreateFixtureUser<
    T extends CreatedFixtureUser
> = (
    email: string
) => Promise<T>;

export type RegisterFixtureOwnership = (
    identity: FixtureIdentity,
    userId: string
) => Promise<FixtureOwnershipRecord>;

// ========================================
// VALIDATE USER ID
// ========================================

export function validateCreatedUserId(
    userId: unknown
): string {

    if (
        typeof userId !== "string" &&
        typeof userId !== "number" &&
        typeof userId !== "bigint"
    ) {
        throw new Error(
            "Created fixture user must have a valid ID"
        );
    }

    const id = String(userId);

    if (!/^[1-9]\d*$/.test(id)) {
        throw new Error(
            "Invalid created fixture user ID"
        );
    }

    return id;
}

// ========================================
// CREATE AND REGISTER FIXTURE USER
// ========================================

export async function createRegisteredFixtureUser<
    T extends CreatedFixtureUser
>(
    createUser: CreateFixtureUser<T>,
    registerOwnership: RegisterFixtureOwnership =
        registerCreatedFixtureUser
): Promise<RegisteredFixtureResult<T>> {

    // ------------------------------------
    // 1. ENVIRONMENT SAFETY
    // ------------------------------------

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Fixture setup requires NODE_ENV=test"
        );
    }

    // ------------------------------------
    // 2. GENERATE FIXTURE IDENTITY
    // ------------------------------------

    const identity = createFixtureIdentity();

    // ------------------------------------
    // 3. CREATE USER
    // ------------------------------------

    // The callback must use the exact
    // email supplied by this helper.

    const user = await createUser(
        identity.email
    );

    // ------------------------------------
    // 4. VERIFY RETURNED USER ID
    // ------------------------------------

    if (!user || typeof user !== "object") {
        throw new Error(
            "Test user creation returned invalid data"
        );
    }

    const userId = validateCreatedUserId(
        user.id
    );

    // ------------------------------------
    // 5. REGISTER OWNERSHIP
    // ------------------------------------

    // Registration verifies that the exact
    // user ID and fixture email exist in
    // crowdgate_test_db.
    //
    // If registration fails, the error
    // propagates to the test.

    const ownership = await registerOwnership(
        identity,
        userId
    );

    // ------------------------------------
    // 6. RETURN RESULT
    // ------------------------------------

    return {
        identity,
        user,
        ownership
    };
}