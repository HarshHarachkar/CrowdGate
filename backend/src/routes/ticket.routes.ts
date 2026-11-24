import { Router } from "express";

import {
    issueTicketController
} from "../controllers/ticket.controller.js";

import {
    authenticate
} from "../middleware/authenticate.js";

import {
    authorize
} from "../middleware/authorize.js";

const router = Router();

router.post(
    "/:eventId/tickets",
    authenticate,
    authorize("ORGANIZER"),
    issueTicketController
);

export default router;