import express from "express";
import mongoose from "mongoose";
import Discount from "../models/Discount.js";

const router = express.Router();

const DISCOUNT_TYPES = ["Percentage", "Fixed"];

const APPLIES_TO = [
  "All Classes",
  "Specific Class",
  "Class Range",
  "Student Specific",
];

const STATUSES = ["Active", "Inactive"];

function parseDate(value, fieldName) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ${fieldName}.`);
  }

  return date;
}

function validateDiscount(body = {}) {
  const name = String(body.name || "").trim();
  const type = String(body.type || "").trim();
  const value = Number(body.value);
  const appliesTo = String(
    body.appliesTo || "All Classes"
  ).trim();

  if (!name) {
    throw new Error("Discount name is required.");
  }

  if (!DISCOUNT_TYPES.includes(type)) {
    throw new Error("Invalid discount type.");
  }

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Discount value must be greater than zero.");
  }

  if (type === "Percentage" && value > 100) {
    throw new Error("Percentage discount cannot exceed 100%.");
  }

  if (!APPLIES_TO.includes(appliesTo)) {
    throw new Error("Invalid discount applicability.");
  }

  const className = String(body.className || "").trim();
  const fromClass = String(body.fromClass || "").trim();
  const toClass = String(body.toClass || "").trim();
  const admissionNo = String(body.admissionNo || "").trim();

  if (appliesTo === "Specific Class" && !className) {
    throw new Error("Please select a class.");
  }

  if (
    appliesTo === "Class Range" &&
    (!fromClass || !toClass)
  ) {
    throw new Error("Please select both classes for the range.");
  }

  if (appliesTo === "Student Specific" && !admissionNo) {
    throw new Error("Admission number is required for a student-specific discount.");
  }

  const validFrom = parseDate(body.validFrom, "valid from date");
  const validTill = parseDate(body.validTill, "valid till date");

  if (validFrom && validTill && validTill < validFrom) {
    throw new Error("Valid Till cannot be earlier than Valid From.");
  }

  const status = String(body.status || "Active").trim();

  if (!STATUSES.includes(status)) {
    throw new Error("Invalid discount status.");
  }

  let studentId = null;

  if (body.studentId) {
    if (!mongoose.isValidObjectId(body.studentId)) {
      throw new Error("Invalid student ID.");
    }

    studentId = body.studentId;
  }

  return {
    name,
    type,
    value,
    appliesTo,
    className,
    fromClass,
    toClass,
    studentId,
    admissionNo,
    validFrom,
    validTill,
    status,
    remarks: String(body.remarks || "").trim(),
    createdBy: String(body.createdBy || "").trim(),
  };
}

// GET /api/finance/discounts
router.get("/", async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const status = String(req.query.status || "").trim();

    const filter = {};

    if (STATUSES.includes(status)) {
      filter.status = status;
    }

    if (search) {
      const regex = new RegExp(
        search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      filter.$or = [
        { name: regex },
        { appliesTo: regex },
        { className: regex },
        { admissionNo: regex },
        { type: regex },
      ];
    }

    const discounts = await Discount.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    const [total, active, percentage, fixed] =
      await Promise.all([
        Discount.countDocuments(),
        Discount.countDocuments({ status: "Active" }),
        Discount.countDocuments({ type: "Percentage" }),
        Discount.countDocuments({ type: "Fixed" }),
      ]);

    return res.json({
      success: true,
      count: discounts.length,
      discounts,
      summary: {
        total,
        active,
        percentage,
        fixed,
      },
    });
  } catch (error) {
    console.error("Get discounts error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch discounts.",
    });
  }
});

// GET /api/finance/discounts/:id
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid discount ID.",
      });
    }

    const discount = await Discount.findById(req.params.id).lean();

    if (!discount) {
      return res.status(404).json({
        success: false,
        message: "Discount not found.",
      });
    }

    return res.json({ success: true, discount });
  } catch (error) {
    console.error("Get discount detail error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch discount details.",
    });
  }
});

// POST /api/finance/discounts
router.post("/", async (req, res) => {
  try {
    const payload = validateDiscount(req.body);

    const discount = await Discount.create(payload);

    return res.status(201).json({
      success: true,
      message: "Discount created successfully.",
      discount,
    });
  } catch (error) {
    console.error("Create discount error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Unable to create discount.",
    });
  }
});

// PUT /api/finance/discounts/:id
router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid discount ID.",
      });
    }

    const payload = validateDiscount(req.body);

    const discount = await Discount.findByIdAndUpdate(
      req.params.id,
      payload,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!discount) {
      return res.status(404).json({
        success: false,
        message: "Discount not found.",
      });
    }

    return res.json({
      success: true,
      message: "Discount updated successfully.",
      discount,
    });
  } catch (error) {
    console.error("Update discount error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Unable to update discount.",
    });
  }
});

// DELETE /api/finance/discounts/:id
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid discount ID.",
      });
    }

    const discount = await Discount.findByIdAndDelete(
      req.params.id
    );

    if (!discount) {
      return res.status(404).json({
        success: false,
        message: "Discount not found.",
      });
    }

    return res.json({
      success: true,
      message: "Discount deleted successfully.",
    });
  } catch (error) {
    console.error("Delete discount error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete discount.",
    });
  }
});

export default router;