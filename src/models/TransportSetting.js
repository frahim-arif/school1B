
import mongoose from "mongoose";

const transportSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "transport",
      unique: true,
    },
    schoolName: {
      type: String,
      default: "Adarsha Markaz Academy",
    },
    session: {
      type: String,
      default: "",
    },
    transportPhone: {
      type: String,
      default: "",
    },
    emergencyPhone: {
      type: String,
      default: "",
    },
    email: {
      type: String,
      default: "",
    },
    currency: {
      type: String,
      default: "INR",
    },
    pickupTime: {
      type: String,
      default: "07:00",
    },
    dropTime: {
      type: String,
      default: "14:00",
    },
    dueDay: {
      type: Number,
      default: 10,
      min: 1,
      max: 31,
    },
    lateFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    gracePeriod: {
      type: Number,
      default: 0,
      min: 0,
    },
    attendanceEnabled: {
      type: Boolean,
      default: true,
    },
    notificationsEnabled: {
      type: Boolean,
      default: true,
    },
    transportActive: {
      type: Boolean,
      default: true,
    },
    termsAndConditions: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

export default mongoose.model("TransportSetting", transportSettingSchema);
