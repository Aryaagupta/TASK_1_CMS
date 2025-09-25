import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import bodyParser from "body-parser";
import multer from "multer";

const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: "10mb" })); // allow larger JSON payloads for base64 images

// Multer setup for file upload (memory storage keeps file in buffer)
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// MongoDB Atlas connection
mongoose
  .connect(
    "mongodb+srv://Arya:5128%40ETSEC@cms.vwaarb8.mongodb.net/cms_db",
  )
  .then(() => console.log("MongoDB connected to cms_db"))
  .catch((err) => console.error("MongoDB connection error:", err));

// Schema
const itemSchema = new mongoose.Schema({
  item_serial: { type: String, required: true, unique: true },
  item_name: { type: String, required: true },
  item_short_desc: { type: String },
  item_desc: { type: String },
  item_img: { type: Buffer }, //will store the image in binary format
});

const Item = mongoose.model("Item", itemSchema);

// CREATE → Add new item
app.post("/api/items", upload.single("item_img"), async (req, res) => {
  try {
    console.log("Request received", { body: req.body, file: req.file });
    const { item_serial, item_name, item_short_desc, item_desc } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: "Item image is required" });
    }

    console.log("Creating Item", { item_serial, item_name, item_short_desc, item_desc });
    console.log("File uploaded", { mimetype: req.file.mimetype, size: req.file.size });
    const item = new Item({
      item_serial,
      item_name,
      item_short_desc,
      item_desc,
      item_img: req.file.buffer,
    });

    await item.save();
    console.log("Item saved successfully", item);
    res.status(201).json({ message: "Item created successfully", item });
  } catch (err) {
    console.error("Create Item Error:", err);
    res.status(500).json({
      message: "Failed to create item",
      error: err.message,
    });
  }
});

// READ → fetch all items
app.get("/api/items", async (req, res) => {
  try {
    const items = await Item.find();

    // Convert binary image buffer to base64 so frontend can display it
    const formattedItems = items.map(item => ({
      ...item.toObject(),
      item_img: item.item_img
        ? `data:image/png;base64,${item.item_img.toString("base64")}`
        : null,
    }));

    res.json(formattedItems);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch items", error: err.message });
  }
});

// POST → search items by encoded body
app.post("/api/items/search", async (req, res) => {
  try {
    // Step 1: Get base64 string from request body
    const { encoded } = req.body;
    if (!encoded) {
      return res.status(400).json({ message: "Missing encoded search data" });
    }

    // Step 2: Decode base64
    let decoded;
    try {
      decoded = Buffer.from(encoded, "base64").toString("utf-8");
    } catch (err) {
      return res.status(400).json({ message: "Invalid base64 string" });
    }

    // Step 3: Parse decoded JSON
    let parsed;
    try {
      parsed = JSON.parse(decoded);
    } catch (err) {
      return res.status(400).json({ message: "Decoded data is not valid JSON" });
    }

    // Step 4: Input sanitation (escape regex special chars, trim)
    const sanitizeInput = (input) => {
      if (typeof input !== "string") return "";
      return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").trim();
    };

    const item_name = sanitizeInput(parsed.item_name);
    const item_serial = sanitizeInput(parsed.item_serial);

    // Step 5: Build query safely
    let query = {};
    if (item_name) {
      query.item_name = { $regex: item_name, $options: "i" };
    }
    if (item_serial) {
      query.item_serial = item_serial;
    }

    // Step 6: Fetch from DB
    const items = await Item.find(query);

    // Convert binary image buffer to base64 so frontend can use it
    const formattedItems = items.map(item => ({
      ...item.toObject(),
      item_img: item.item_img
        ? `data:image/png;base64,${item.item_img.toString("base64")}`
        : null,
    }));

    res.json(formattedItems);
  } catch (err) {
    res.status(500).json({ message: "Search failed", error: err.message });
  }
}); // ✅ properly closes app.post

// UPDATE → Update an existing item by ID
app.put("/api/items/:id", upload.single("item_img"), async (req, res) => {
  try {
    const { item_serial, item_name, item_short_desc, item_desc } = req.body;
    const itemId = req.params.id;

    // Find the item first
    const itemToUpdate = await Item.findById(itemId);

    if (!itemToUpdate) {
      return res.status(404).json({ message: "Item not found" });
    }

    // Update the fields with new data
    itemToUpdate.item_serial = item_serial;
    itemToUpdate.item_name = item_name;
    itemToUpdate.item_short_desc = item_short_desc;
    itemToUpdate.item_desc = item_desc;

    // If a new image file is uploaded, update the image
    if (req.file) {
      itemToUpdate.item_img = req.file.buffer;
    }

    // Save the updated item
    const updatedItem = await itemToUpdate.save();

    res.json({ message: "Item updated successfully", item: updatedItem });
  } catch (err) {
    console.error("Update Item Error:", err);
    res
      .status(500)
      .json({ message: "Failed to update item", error: err.message });
  }
});

// DELETE → Delete an item by ID
app.delete("/api/items/:id", async (req, res) => {
  try {
    const itemId = req.params.id;
    const deletedItem = await Item.findByIdAndDelete(itemId);

    if (!deletedItem) {
      return res.status(404).json({ message: "Item not found" });
    }

    res.json({ message: "Item deleted successfully", item: deletedItem });
  } catch (err) {
    console.error("Delete Item Error:", err);
    res
      .status(500)
      .json({ message: "Failed to delete item", error: err.message });
  }
});

const PORT = 5000;
app.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`)
);
