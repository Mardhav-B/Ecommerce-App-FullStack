import { Router } from "express";
import {
  fetchProducts,
  fetchProductById,
  addProduct,
  editProduct,
  removeProduct,
} from "../controllers/product.controller";
import { authenticate } from "../middleware/auth.middleware";

const router = Router();

router.get("/", fetchProducts);
router.get("/:id", fetchProductById);

router.post("/", authenticate, addProduct);
router.put("/:id", authenticate, editProduct);
router.delete("/:id", authenticate, removeProduct);

export default router;
