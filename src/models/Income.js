import mongoose from "mongoose";

const incomeSchema = new mongoose.Schema(
  {
    receipt: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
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
    paymentMethod: {
      type: String,
      enum: ["Cash", "UPI", "Card", "Bank Transfer", "Cheque", "Other"],
      default: "Cash",
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    reference: {
      type: String,
      trim: true,
      default: "",
    },
    receivedFrom: {
      type: String,
      trim: true,
      default: "",
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

incomeSchema.index({ date: -1, category: 1 });

export default mongoose.models.Income ||
  mongoose.model("Income", incomeSchema);