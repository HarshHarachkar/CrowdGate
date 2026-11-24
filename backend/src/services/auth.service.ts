import argon2 from "argon2";

import { createUser } from "../repositories/user.repository.js";
import {
    findUserByEmail
} from "../repositories/user.repository.js";

import {
    generateAccessToken
} from "../config/jwt.js";

import type {
    LoginInput
} from "../validators/auth.validator.js";


import type { RegisterInput } from "../validators/auth.validator.js";

export async function registerUser(data: RegisterInput) {

    const passwordHash = await argon2.hash(
        data.password,
        {
            type: argon2.argon2id
        }
    );

    const user = await createUser(
        data.fullName,
        data.email,
        passwordHash
    );

    return user;
}
export async function loginUser(data: LoginInput) {

    const user = await findUserByEmail(data.email);

    if (!user) {
        return null;
    }

    const isPasswordValid = await argon2.verify(
        user.password_hash,
        data.password
    );

    if (!isPasswordValid) {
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