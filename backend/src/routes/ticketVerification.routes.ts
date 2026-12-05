import { Router } from "express";

import {
    verifyTicketController
} from "../controllers/ticketVerification.controller.js";

import {
    authenticate
} from "../middleware/authenticate.js";

import {
    authorize
} from "../middleware/authorize.js";

const router = Router();

router.post(
    "/verify",
    authenticate,
    authorize("STAFF"),
    verifyTicketController
);

export default router;