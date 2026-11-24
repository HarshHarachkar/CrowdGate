import type {
    Request,
    Response,
    NextFunction
} from "express";

import type {
    UserRecord
} from "../repositories/user.repository.js";

type UserRole = "ATTENDEE" | "STAFF" | "ORGANIZER";

export function authorize(...allowedRoles: UserRole[]) {

    return (
        _req: Request,
        res: Response,
        next: NextFunction
    ) => {

        const user = res.locals.authUser as
            UserRecord | undefined;

        if (!user) {
            res.status(401).json({
                success: false,
                message: "Authentication required"
            });

            return;
        }

        if (!allowedRoles.includes(user.role as UserRole)) {
            res.status(403).json({
                success: false,
                message: "Access forbidden"
            });

            return;
        }

        next();
    };
}