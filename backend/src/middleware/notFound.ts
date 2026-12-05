import type {
    Request,
    Response,
    NextFunction
} from "express";

import {
    AppError
} from "../errors/AppError.js";

export function notFound(
    _req: Request,
    _res: Response,
    next: NextFunction
): void {

    next(
        new AppError(
            404,
            "API endpoint not found",
            "ENDPOINT_NOT_FOUND"
        )
    );

}