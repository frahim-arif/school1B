
import dns from "node:dns";
import dotenv from "dotenv";
import mongoose from "mongoose";
import AdmissionSetting from "./src/models/AdmissionSetting.js";

dns.setServers(["8.8.8.8", "1.1.1.1"]);





dotenv.config({ path: "./.env" });

async function run() {
  try {
    console.log("MongoDB URI loaded:", !!process.env.MONGODB_URI);

    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI .env file mein nahi mila.");
    }

  await mongoose.connect(process.env.MONGODB_URI);

console.log("📦 Local Database:", mongoose.connection.name);
console.log("🌐 Local MongoDB Host:", mongoose.connection.host);

    console.log("MongoDB connected!");

    await AdmissionSetting.findOneAndUpdate(
      { academicSession: "2027-2028" },
      {
        $set: {
          isOpen: true,
          allowedClasses: [
            "Nursery", "LKG", "UKG",
            "I", "II", "III", "IV", "V",
            "VI", "VII", "VIII", "IX", "X",
            "XI", "XII"
          ],
          instructions: "Please fill all required details carefully.",
          startDate: null,
          endDate: null
        }
      },
      { upsert: true, new: true, runValidators: true }
    );
    
    const saved = await AdmissionSetting.findOne({
  academicSession: "2027-2028"
}).lean();

console.log("SAVED SETTINGS:", saved);
    console.log("Admission settings successfully saved!");
  } catch (error) {
    console.error("ERROR:", error.message);
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

run();