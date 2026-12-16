
import mongoose from "mongoose";

const transportStaffSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    staffType: {
      type: String,
      enum: ["Driver", "Attendant"],
      required: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    alternatePhone: {
      type: String,
      default: "",
      trim: true,
    },
    licenseNumber: {
      type: String,
      default: "",
      trim: true,
      uppercase: true,
    },
    licenseExpiry: {
      type: Date,
      default: null,
    },
    address: {
      type: String,
      default: "",
      trim: true,
    },
    assignedVehicle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransportVehicle",
      default: null,
    },
    joiningDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
  },
  { timestamps: true }
);

export default mongoose.model("TransportStaff", transportStaffSchema);
