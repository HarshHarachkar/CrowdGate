import type {
    Request,
    Response,
    NextFunction
} from "express";

import { verifyAccessToken } from "../config/jwt.js";

import { findUserById } from "../repositories/user.repository.js";

export async function authenticate(
    req: Request,
    res: Response,
    next: NextFunction
) {

    const authorization = req.headers.authorization;

    if (!authorization) {
        res.status(401).json({
            success: false,
            message: "Authentication required"
        });

        return;
    }

    const parts = authorization.split(" ");

    if (
        parts.length !== 2 ||
        parts[0] !== "Bearer" ||
        !parts[1]
    ) {
        res.status(401).json({
            success: false,
            message: "Invalid authorization header"
        });

        return;
    }

    let userId: string;

    try {
        userId = await verifyAccessToken(parts[1]);
    } catch {
        res.status(401).json({
            success: false,
            message: "Invalid or expired access token"
        });

        return;
    }

    try {
        const user = await findUserById(userId);

        if (!user) {
            res.status(401).json({
                success: false,
                message: "Account no longer available"
            });

            return;
        }

        res.locals.authUser = user;

        next();

    } catch (error) {
        next(error);
    }
}