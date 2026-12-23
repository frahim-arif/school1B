
import express from "express";

import {
  create,
  view,
  viewSingle,
  verify,
  revoke,
} from "../controllers/certificate.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { adminOnly } from "../middleware/adminOnly.js";

const router = express.Router();

// Public certificate verification
router.get("/verify/:certificateNumber", verify);

// Admin-only routes
router.post("/create", protect, adminOnly, create);
router.get("/", protect, adminOnly, view);
router.get("/single/:id", protect, adminOnly, viewSingle);
router.patch("/:id/revoke", protect, adminOnly, revoke);

export default router;
