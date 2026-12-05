import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    AppError
} from "../errors/AppError.js";

// ========================================
// ERROR RESPONSE TYPE
// ========================================

interface ErrorResponse {
    success: false;
    message: string;
    code: string;
}

// ========================================
// HTTP ERROR DETECTION
// ========================================

interface HttpErrorLike {
    status?: number;
    statusCode?: number;
    type?: string;
}

function isHttpErrorLike(
    error: unknown
): error is Error & HttpErrorLike {

    return (
        error instanceof Error &&
        (
            "status" in error ||
            "statusCode" in error ||
            "type" in error
        )
    );
}

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

export function errorHandler(
    error: unknown,
    _req: Request,
    res: Response<ErrorResponse>,
    _next: NextFunction
): void {

    if (res.headersSent) {
        _next(error);
        return;
    }

    // ====================================
    // KNOWN APPLICATION ERRORS
    // ====================================

    if (error instanceof AppError) {

        res.status(error.statusCode).json({
            success: false,
            message: error.message,
            code: error.code
        });

        return;
    }

    // ====================================
    // EXPRESS BODY PARSER ERRORS
    // ====================================

    if (isHttpErrorLike(error)) {

        if (
            error.type === "entity.parse.failed" &&
            error.status === 400
        ) {

            res.status(400).json({
                success: false,
                message: "Invalid JSON request body",
                code: "INVALID_JSON"
            });

            return;
        }

        if (
            error.type === "entity.too.large" &&
            error.status === 413
        ) {

            res.status(413).json({
                success: false,
                message: "Request body is too large",
                code: "PAYLOAD_TOO_LARGE"
            });

            return;
        }

    }

    // ====================================
    // UNEXPECTED ERRORS
    // ====================================

    console.error(
        "Unexpected server error:",
        error
    );

    res.status(500).json({
        success: false,
        message: "Internal server error",
        code: "INTERNAL_SERVER_ERROR"
    });
}