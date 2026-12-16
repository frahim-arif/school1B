
import mongoose from "mongoose";

const transportFeeSchema = new mongoose.Schema(
  {
    assignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransportAssignment",
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },
    admissionNo: {
      type: String,
      required: true,
    },
    studentName: {
      type: String,
      required: true,
    },
    studentClass: {
      type: String,
      default: "",
    },
    route: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransportRoute",
    },
    routeName: {
      type: String,
      default: "",
    },
    vehicleNumber: {
      type: String,
      default: "",
    },
    month: {
      type: String,
      required: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    feeAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    paymentMode: {
      type: String,
      enum: ["Cash", "Online", "Bank Transfer", "Cheque", "Other"],
      default: "Cash",
    },
    receiptNo: {
      type: String,
      default: "",
      trim: true,
    },
    remarks: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["Paid", "Partial", "Pending"],
      default: "Pending",
    },
  },
  { timestamps: true }
);

transportFeeSchema.index({ assignment: 1, month: 1 }, { unique: true });

transportFeeSchema.index(
  { receiptNo: 1 },
  {
    unique: true,
    partialFilterExpression: { receiptNo: { $type: "string", $gt: "" } },
  }
);

export default mongoose.model("TransportFee", transportFeeSchema);
