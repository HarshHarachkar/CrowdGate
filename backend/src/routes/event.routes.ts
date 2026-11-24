import { Router } from "express";

import {
    createEventController
} from "../controllers/event.controller.js";

import {
    authenticate
} from "../middleware/authenticate.js";

import {
    authorize
} from "../middleware/authorize.js";

const router = Router();

router.post(
    "/",
    authenticate,
    authorize("ORGANIZER"),
    createEventController
);

export default router;