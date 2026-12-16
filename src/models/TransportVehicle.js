
import mongoose from "mongoose";

const transportVehicleSchema = new mongoose.Schema(
  {
    vehicleNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    vehicleType: {
      type: String,
      required: true,
      trim: true,
    },
    vehicleModel: {
      type: String,
      default: "",
      trim: true,
    },
    seatingCapacity: {
      type: Number,
      required: true,
      min: 1,
    },
    assignedRoute: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransportRoute",
      default: null,
    },
    driverName: {
      type: String,
      default: "",
      trim: true,
    },
    driverPhone: {
      type: String,
      default: "",
      trim: true,
    },
    insuranceExpiry: {
      type: Date,
      default: null,
    },
    fitnessExpiry: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["Active", "Inactive", "Maintenance"],
      default: "Active",
    },
  },
  { timestamps: true }
);

export default mongoose.model("TransportVehicle", transportVehicleSchema);
