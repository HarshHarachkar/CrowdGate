import { Router } from "express";

import {
    createEventController,
    listEventsController,
    myEventsController,
    eventDetailsController,
    updateEventController,
    publishEventController,
    cancelEventController
} from "../controllers/event.controller.js";

import {
    authenticate
} from "../middleware/authenticate.js";

import {
    authorize
} from "../middleware/authorize.js";

const router = Router();

// Public: List published events
router.get("/", listEventsController);

// Organizer: View own events
router.get(
    "/mine",
    authenticate,
    authorize("ORGANIZER"),
    myEventsController
);

// Public: View published event details
router.get("/:id", eventDetailsController);

// Organizer: Create event
router.post(
    "/",
    authenticate,
    authorize("ORGANIZER"),
    createEventController
);
router.patch(
    "/:id",
    authenticate,
    authorize("ORGANIZER"),
    updateEventController
);
router.patch(
    "/:id/cancel",
    authenticate,
    authorize("ORGANIZER"),
    cancelEventController
);
router.patch(
    "/:id/publish",
    authenticate,
    authorize("ORGANIZER"),
    publishEventController
);
export default router;