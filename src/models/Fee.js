import mongoose from "mongoose";

const feeSchema = new mongoose.Schema(
  {
    receipt: {
      type: String,
      unique: true,
      required: true,
      index: true,
      trim: true,
    },

    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      default: null,
      index: true,
    },

    admissionNo: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    student: {
      type: String,
      required: true,
      trim: true,
    },

    className: {
      type: String,
      required: true,
      trim: true,
    },

    section: {
      type: String,
      default: "",
      trim: true,
    },

    rollNo: {
      type: Number,
      default: null,
    },

    // Example: 2026-2027
    session: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    paid: {
      type: Number,
      default: 0,
      min: 0,
    },

    due: {
      type: Number,
      required: true,
      min: 0,
    },

    paymentDate: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["Paid", "Partial", "Pending"],
      default: "Pending",
      index: true,
    },

    paymentMethod: {
      type: String,
      enum: ["Cash", "UPI", "Card", "Bank Transfer", "Other"],
      default: "Cash",
    },

    remarks: {
      type: String,
      trim: true,
      default: "",
    },

    collectedBy: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

// One fee record per student, class and academic session.
// Existing records without a session are not included in this index.
feeSchema.index(
  { admissionNo: 1, className: 1, session: 1 },
  {
    unique: true,
    partialFilterExpression: {
      session: { $type: "string" },
    },
  }
);

feeSchema.index({ paymentDate: -1 });
feeSchema.index({ studentId: 1, session: 1 });

export default mongoose.models.Fee ||
  mongoose.model("Fee", feeSchema);