import mongoose from "mongoose";

const financeSettingSchema = new mongoose.Schema(
  {
    schoolName: {
      type: String,
      default: "Adarsha Markaz Academy",
      trim: true,
    },
    currency: {
      type: String,
      default: "INR",
      trim: true,
    },
    receiptPrefix: {
      type: String,
      default: "FIN",
      trim: true,
    },
    paymentMethods: {
      type: [String],
      default: ["Cash", "UPI", "Bank Transfer", "Card"],
    },
  },
  { timestamps: true }
);

export default mongoose.models.FinanceSetting ||
  mongoose.model("FinanceSetting", financeSettingSchema);