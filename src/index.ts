import express from "express";
import path from "path";
import { WebSocketServer, WebSocket } from "ws";
import jpeg from "jpeg-js";
import Kinect2 from "kinect2";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "..", "public")));

const server = app.listen(PORT, () => {
  console.log(`✅ Server http://localhost:${PORT}`);
});

const wss = new WebSocketServer({ server });
const clients = new Set<WebSocket>();

wss.on("connection", (ws) => {
  clients.add(ws);
  console.log("🌐 WS client connected. Total:", clients.size);
  ws.on("close", () => {
    clients.delete(ws);
    console.log("🌐 WS client disconnected. Total:", clients.size);
  });
});

interface BroadcastMessage {
  type: string;
  w?: number;
  h?: number;
  mime?: string;
  data?: string;
}

function broadcast(obj: BroadcastMessage) {
  if (clients.size === 0) return;
  const str = JSON.stringify(obj);        // send as TEXT
  for (const ws of clients) {
    if (ws.readyState === ws.OPEN) ws.send(str);
  }
}

const kinect = new Kinect2();
if (!kinect.open()) {
  console.error("❌ Could not open Kinect v2. Make sure no other app is using it.");
  process.exit(1);
}

// Use multi-source (more reliable for color than openColorReader on some setups)
kinect.openMultiSourceReader({ frameTypes: Kinect2.FrameType.color });

let lastSent = 0;
const MAX_FPS_MS = 300; // ~10 FPS
const COLOR_W = 1920;
const COLOR_H = 1080;

let frameCount = 0;

kinect.on("multiSourceFrame", (frame: Kinect2.MultiSourceFrame) => {
  if (!frame || !frame.color || !frame.color.buffer) return;
  const now = Date.now();
  if (now - lastSent < MAX_FPS_MS) return;
  lastSent = now;

  const bgra: Buffer = frame.color.buffer;
  frameCount++;
  if (frameCount % 30 === 0) {
    console.log(`🎥 Color frames: ${frameCount}, buf bytes: ${bgra.length}, WS clients: ${clients.size}`);
  }

  // Convert BGRA -> RGBA for jpeg-js
  const rgba = Buffer.allocUnsafe(COLOR_W * COLOR_H * 4);
  for (let i = 0, j = 0; i < bgra.length; i += 4, j += 4) {
    const b = bgra[i], g = bgra[i + 1], r = bgra[i + 2];
    rgba[j] = r; rgba[j + 1] = g; rgba[j + 2] = b; rgba[j + 3] = 255;
  }

  const jpegImage = jpeg.encode({ data: rgba, width: COLOR_W, height: COLOR_H }, 80);
  broadcast({
    type: "color",
    w: COLOR_W,
    h: COLOR_H,
    mime: "image/jpeg",
    data: jpegImage.data.toString("base64"),
  });
});

process.on("SIGINT", () => {
  try { kinect.closeMultiSourceReader(); kinect.close(); } catch {
    // Ignore errors during Kinect shutdown
  }
  process.exit(0);
});
