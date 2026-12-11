const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const rooms = new Map(); // roomId -> { players: [{ ws, color }] }

const server = http.createServer((req, res) => {
  const filePath = path.join(__dirname, "public", "index.html");
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500);
      res.end("Error loading index.html");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(content);
  });
});

const wss = new WebSocketServer({ server });

function send(ws, payload) {
  if (ws && ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

wss.on("connection", (ws) => {
  let currentRoom = null;
  let playerColor = null;

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === "join") {
      const roomId = String(msg.room || "").trim().toUpperCase().slice(0, 12);
      if (!roomId) return;

      if (!rooms.has(roomId)) {
        rooms.set(roomId, { players: [] });
      }
      const room = rooms.get(roomId);

      if (room.players.length >= 2) {
        send(ws, { type: "error", message: "Room already has 2 players." });
        return;
      }

      currentRoom = roomId;
      playerColor = room.players.length === 0 ? "w" : "b";
      room.players.push({ ws, color: playerColor });

      send(ws, { type: "joined", room: roomId, color: playerColor });

      if (room.players.length === 2) {
        for (const p of room.players) {
          send(p.ws, { type: "ready" });
        }
      }
    }

    if (msg.type === "move" && currentRoom) {
      const room = rooms.get(currentRoom);
      if (!room) return;
      for (const p of room.players) {
        if (p.ws !== ws) {
          send(p.ws, { type: "move", move: msg.move });
        }
      }
    }

    if (msg.type === "reset" && currentRoom) {
      const room = rooms.get(currentRoom);
      if (!room) return;
      for (const p of room.players) {
        send(p.ws, { type: "reset" });
      }
    }
  });

  ws.on("close", () => {
    if (!currentRoom) return;
    const room = rooms.get(currentRoom);
    if (!room) return;

    room.players = room.players.filter((p) => p.ws !== ws);
    for (const p of room.players) {
      send(p.ws, { type: "opponent_left" });
    }
    if (room.players.length === 0) {
      rooms.delete(currentRoom);
    }
  });
});

server.listen(PORT, () => {
  console.log(`Chess server running at http://localhost:${PORT}`);
});
