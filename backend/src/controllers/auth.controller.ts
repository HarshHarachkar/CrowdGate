import type { Request, Response, NextFunction } from "express";

import {
    registerSchema,
    loginSchema
} from "../validators/auth.validator.js";

import {
    registerUser,
    loginUser
} from "../services/auth.service.js";
import type {
    UserRecord
} from "../repositories/user.repository.js";

// ==================== REGISTER CONTROLLER ====================

export async function registerController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const validation = registerSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid registration data",
                errors: validation.error.flatten()
            });
            return;
        }

        const user = await registerUser(validation.data);

        res.status(201).json({
            success: true,
            message: "User registered successfully",
            user
        });

    } catch (error: unknown) {

        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
        ) {
            res.status(409).json({
                success: false,
                message: "An account with this email already exists"
            });
            return;
        }

        next(error);
    }
}

// ==================== LOGIN CONTROLLER ====================

export async function loginController(
    req: Request,
    res: Response,
    next: NextFunction
) {
    try {
        const validation = loginSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                success: false,
                message: "Invalid login data"
            });
            return;
        }

        const result = await loginUser(validation.data);

        if (!result) {
            res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
            return;
        }

        res.status(200).json({
            success: true,
            message: "Login successful",
            ...result
        });

    } catch (error) {
        next(error);
    }
}
export function getProfileController(
    _req: Request,
    res: Response
) {

    const user = res.locals.authUser as UserRecord;

    res.status(200).json({
        success: true,
        message: "Profile fetched successfully",
        user
    });
}