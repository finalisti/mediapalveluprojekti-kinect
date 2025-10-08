import express from "express";
import path from "path";
import { WebSocketServer, WebSocket } from "ws";
import jpeg from "jpeg-js";
import Kinect2 from "kinect2";

const app = express();
const PORT = process.env.PORT || 3000;

// Serve the static client
app.use(express.static(path.join(__dirname, "..", "public")));

const server = app.listen(PORT, () => {
  console.log(`✅ Server http://localhost:${PORT}`);
});

// --- WebSocket setup ---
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

type BroadcastMessage =
  | { type: "color"; w: number; h: number; mime: "image/jpeg"; data: string }
  | {
      type: "body";
      bodies: Array<{
        tracked: true;
        joints: Array<{
          name: string;
          colorX?: number;
          colorY?: number;
          trackingState: number;
        }>;
      }>;
    };

function broadcast(obj: BroadcastMessage) {
  if (clients.size === 0) return;
  const str = JSON.stringify(obj); // send TEXT frames
  for (const ws of clients) {
    if (ws.readyState === ws.OPEN) ws.send(str);
  }
}

// --- Kinect setup ---
const kinect = new Kinect2();
if (!kinect.open()) {
  console.error("❌ Could not open Kinect v2. Make sure no other app is using it.");
  process.exit(1);
}

// Request color + body via multi-source (more reliable across setups)
kinect.openMultiSourceReader({
  frameTypes: (Kinect2 as typeof Kinect2).FrameType.color | (Kinect2 as typeof Kinect2).FrameType.body,
});

// Color/frame throttling & constants
const COLOR_W = 1920;
const COLOR_H = 1080;
const MAX_FPS_MS = 33; // ~10 FPS; adjust as you like
let lastSent = 0;
let frameCount = 0;

// Map numeric jointType -> name (in case your build sends numbers)
const JOINT_NAMES = [
  "SpineBase", "SpineMid", "Neck", "Head",
  "ShoulderLeft", "ElbowLeft", "WristLeft", "HandLeft",
  "ShoulderRight", "ElbowRight", "WristRight", "HandRight",
  "HipLeft", "KneeLeft", "AnkleLeft", "FootLeft",
  "HipRight", "KneeRight", "AnkleRight", "FootRight",
  "SpineShoulder", "HandTipLeft", "ThumbLeft", "HandTipRight", "ThumbRight",
];

interface MultiSourceFrame {
  color?: {
    buffer: Buffer;
  };
  body?: {
    bodies: Array<{
      tracked: boolean;
      joints: Array<{
        jointType: number | string;
        colorX?: number;
        colorY?: number;
        trackingState: number;
        name?: string;
      }>;
    }>;
  };
}

kinect.on("multiSourceFrame", (frame: MultiSourceFrame) => {
  if (!frame) return;

  // ---- COLOR ----
  if (frame.color && frame.color.buffer) {
    const now = Date.now();
    if (now - lastSent >= MAX_FPS_MS) {
      lastSent = now;

      const bgra: Buffer = frame.color.buffer;
      frameCount++;
      if (frameCount % 30 === 0) {
        console.log(
          `🎥 Color frames: ${frameCount}, buf bytes: ${bgra.length}, WS clients: ${clients.size}`,
        );
      }

      // Convert BGRA -> RGBA for jpeg-js
      const rgba = Buffer.allocUnsafe(COLOR_W * COLOR_H * 4);
      for (let i = 0, j = 0; i < bgra.length; i += 4, j += 4) {
        const b = bgra[i], g = bgra[i + 1], r = bgra[i + 2];
        rgba[j] = r; rgba[j + 1] = g; rgba[j + 2] = b; rgba[j + 3] = 255;
      }

      const jpegImage = jpeg.encode({ data: rgba, width: COLOR_W, height: COLOR_H }, 60);
      broadcast({
        type: "color",
        w: COLOR_W,
        h: COLOR_H,
        mime: "image/jpeg",
        data: jpegImage.data.toString("base64"),
      });
    }
  }

// ---- BODY (skeleton) ----
if (frame.body && frame.body.bodies) {
  const rawBodies: any[] = frame.body.bodies;

  // Count tracked bodies
  const trackedCount = rawBodies.filter((b) => b && b.tracked).length;
  if ((frameCount % 30) === 0) {
    console.log(`🦴 BodyFrame: tracked=${trackedCount}`);
  }

  // Map outgoing bodies (keep only fields we need to draw)
  const bodies = rawBodies.map((b) => {
    const joints = (b.joints || []).map((j: any) => {
      const name =
        typeof j.jointType === "number"
          ? (JOINT_NAMES[j.jointType] || String(j.jointType))
          : (j.jointType || j.name);
      return {
        name,
        colorX: j.colorX,
        colorY: j.colorY,
        trackingState: j.trackingState,
      };
    });
    return { tracked: !!b.tracked, joints };
  });

  // ALWAYS broadcast, even if 0 tracked, so the client can clear overlays
  broadcast({ type: "body", bodies });
}

});

// Graceful shutdown
process.on("SIGINT", () => {
  try {
    kinect.closeMultiSourceReader();
    kinect.close();
  } catch {
    // ignore cleanup errors
  }
  process.exit(0);
});
