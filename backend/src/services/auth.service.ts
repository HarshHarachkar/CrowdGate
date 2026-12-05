import argon2 from "argon2";

import {
    createUser,
    findUserByEmail
} from "../repositories/user.repository.js";

import {
    generateAccessToken
} from "../config/jwt.js";

import type {
    LoginInput,
    RegisterInput
} from "../validators/auth.validator.js";

// ========================================
// DUMMY ARGON2 PASSWORD HASH
// ========================================

// Generated once when the module loads.
//
// This hash is used only to perform password
// verification work when an account does
// not exist.
//
// It is not associated with a real user.

const dummyPasswordHashPromise = argon2.hash(
    "CrowdGate-Dummy-Password-Not-For-Login",
    {
        type: argon2.argon2id
    }
);

// ========================================
// USER REGISTRATION
// ========================================

export async function registerUser(
    data: RegisterInput
) {

    const passwordHash = await argon2.hash(
        data.password,
        {
            type: argon2.argon2id
        }
    );

    return createUser(
        data.fullName,
        data.email,
        passwordHash
    );
}

// ========================================
// USER LOGIN
// ========================================

export async function loginUser(
    data: LoginInput
) {

    const user = await findUserByEmail(
        data.email
    );

    // Always perform password verification,
    // even when the email doesn't exist.

    const passwordHash = user
        ? user.password_hash
        : await dummyPasswordHashPromise;

    const isPasswordValid = await argon2.verify(
        passwordHash,
        data.password
    );

    if (!user || !isPasswordValid) {
        return null;
    }

    const accessToken = await generateAccessToken(
        user.id
    );

    return {
        accessToken,
        tokenType: "Bearer",
        expiresIn: 900,

        user: {
            id: user.id,
            full_name: user.full_name,
            email: user.email,
            role: user.role
        }
    };
}