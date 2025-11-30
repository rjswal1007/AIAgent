import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import lawRoutes from "./routes/law.routes.js";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

// DB
mongoose.connect(process.env.MONGO_URI, {
  dbName: process.env.MONGO_DB_NAME || "labour_laws",
});
console.log("MongoDB connected");

// Mount routes
app.use("/api/laws", lawRoutes);

app.listen(process.env.PORT || 5000, () =>
  console.log(`🚀 Server running on port ${process.env.PORT || 5000}`)
);
