import express from "express";

import {
  create,
  view,
  viewSingle,
  verify,
  revoke,
} from "../controllers/certificate.controller.js";

import { protect, adminOnly } from "../middleware/auth.js";

const router = express.Router();

// Public verification — login required nahi
router.get("/verify/:certificateNumber", verify);

// Admin-only routes
router.post("/create", protect, adminOnly, create);
router.get("/", protect, adminOnly, view);
router.get("/single/:id", protect, adminOnly, viewSingle);
router.patch("/:id/revoke", protect, adminOnly, revoke);

export default router;