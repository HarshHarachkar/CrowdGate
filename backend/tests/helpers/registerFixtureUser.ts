import {
    createRegisteredFixtureUser
} from "../../src/database/testFixtureSetup.js";

import type {
    RegisteredFixtureResult
} from "../../src/database/testFixtureSetup.js";

import {
    verifyFixtureDatabase
} from "../../src/database/testFixtureInspector.js";

const BASE_URL = "http://127.0.0.1:3000";

const EXPECTED_DATABASE = "crowdgate_test_db";

const FIXTURE_PASSWORD = "CrowdGateFixture@2026";

export interface RegisteredApiUser {
    id: string;
    fullName: string;
    email: string;
    role: string;
}

interface RegistrationResponse {
    success: boolean;
    user?: {
        id: string | number;
        full_name?: string;
        fullName?: string;
        email: string;
        role: string;
    };
}

// ========================================
// VERIFY RUNNING API DATABASE
// ========================================

async function verifyTestApi(): Promise<void> {

    const response = await fetch(
        `${BASE_URL}/api/test/database`,
        {
            method: "GET",
            signal: AbortSignal.timeout(5000)
        }
    );

    if (!response.ok) {
        throw new Error(
            `Test API database check failed: HTTP ${response.status}`
        );
    }

    const result: unknown = await response.json();

    if (
        typeof result !== "object" ||
        result === null ||
        !("database" in result) ||
        result.database !== EXPECTED_DATABASE
    ) {
        throw new Error(
            "DATABASE SAFETY ERROR: API is not connected to crowdgate_test_db"
        );
    }
}

// ========================================
// REGISTER USER THROUGH REAL API
// ========================================

async function registerThroughApi(
    email: string
): Promise<RegisteredApiUser> {

    const response = await fetch(
        `${BASE_URL}/api/auth/register`,
        {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                fullName: "CrowdGate Automated Fixture",
                email,
                password: FIXTURE_PASSWORD
            }),

            signal: AbortSignal.timeout(10000)
        }
    );

    if (response.status !== 201) {
        throw new Error(
            `Fixture registration failed: HTTP ${response.status}`
        );
    }

    const data =
        await response.json() as RegistrationResponse;

    if (
        data.success !== true ||
        !data.user ||
        data.user.id === undefined ||
        data.user.id === null
    ) {
        throw new Error(
            "Invalid registration response"
        );
    }

    if (data.user.email !== email) {
        throw new Error(
            "Registration email mismatch"
        );
    }

    if (data.user.role !== "ATTENDEE") {
        throw new Error(
            "Unexpected registered user role"
        );
    }

    return {
        id: String(data.user.id),

        fullName:
            data.user.full_name ??
            data.user.fullName ??
            "CrowdGate Automated Fixture",

        email: data.user.email,

        role: data.user.role
    };
}

// ========================================
// CREATE AND REGISTER OWNED FIXTURE
// ========================================

export async function registerFixtureUser():
    Promise<
        RegisteredFixtureResult<RegisteredApiUser>
    > {

    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Fixture registration requires NODE_ENV=test"
        );
    }

    // Verify local PostgreSQL connection.
    await verifyFixtureDatabase();

    // Independently verify running HTTP API.
    await verifyTestApi();

    // Create real user and persist ownership.
    return createRegisteredFixtureUser(
        registerThroughApi
    );
}