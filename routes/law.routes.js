import express from "express";
import { getLaws, semanticSearch, getLawById } from "../controllers/law.controller.js";

const router = express.Router();

router.get("/", getLaws);
router.get("/semantic-search", semanticSearch);
router.get("/:id", getLawById);

export default router;
