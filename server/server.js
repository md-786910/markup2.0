require("./config/env");

// Multi-core: the primary process only supervises the workers (utils/cluster.js)
if (require("./utils/cluster").startClusterIfEnabled()) return;

// Sentry must load before everything else so it can instrument Express/HTTP/MongoDB
const { Sentry } = require("./instrument");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const connectDB = require("./config/db");
const app = require("./app");
const User = require("./models/User");
const Project = require("./models/Project");
const mongoose = require("mongoose");
const { resolveAccessAsync } = require("./middleware/projectAccess");
const { isProxyToken } = require("./utils/proxyToken");
const { flushAll, startEmailWorker } = require("./utils/emailQueue");
const { redisEnabled, createConnection, closeRedis } = require("./utils/redis");
const {
  startBillingScheduler,
  stopBillingScheduler,
} = require("./utils/scheduler");
const { ALLOWED_ORIGINS } = require("./config/env");

// Log instead of dying silently; a crash after an uncaught exception is intended
// (state may be corrupt) so the process manager restarts it.
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
  Sentry.captureException(reason);
});
process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
  Sentry.captureException(err);
  Sentry.close(2000).finally(() => process.exit(1));
});

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    const server = http.createServer(app);

    const io = new Server(server, {
      cors: {
        origin: ALLOWED_ORIGINS,
        methods: ["GET", "POST"],
        credentials: true,
      },
      // Long-polling needs every request of a client on the same process, which
      // multiple workers can't guarantee: WebSocket only when clustered.
      ...(process.env.CLUSTER_WORKERS ? { transports: ["websocket"] } : {}),
    });

    // Multi-instance: fan socket.io events out through Redis so users connected
    // to different API instances see each other's pins, comments and presence.
    if (redisEnabled) {
      const { createAdapter } = require("@socket.io/redis-adapter");
      io.adapter(
        createAdapter(
          createConnection("socket-pub"),
          createConnection("socket-sub"),
        ),
      );
    }

    // Socket.IO JWT authentication middleware
    io.use(async (socket, next) => {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("No token provided"));
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, {
          algorithms: ["HS256"],
        });
        if (isProxyToken(decoded) || decoded.purpose) return next(new Error("Invalid token"));
        const user = await User.findById(decoded.id).select(
          "name email role organization sessionToken",
        );
        if (!user) return next(new Error("User not found"));
        // Single-session enforcement, same as the HTTP auth middleware
        if (
          !user.sessionToken ||
          decoded.sessionToken !== user.sessionToken
        ) {
          return next(new Error("Session expired"));
        }
        socket.user = user;
        socket.tokenExp = decoded.exp;
        // socket.data is visible to other instances (fetchSockets via the Redis adapter)
        socket.data.userId = user._id.toString();
        next();
      } catch (err) {
        next(new Error("Invalid token"));
      }
    });

    // Connection handler — room management + presence tracking
    io.on("connection", (socket) => {
      // Auto-join personal user room for targeted notifications
      if (socket.user?._id) {
        socket.join(`user:${socket.user._id.toString()}`);
      }
      // Organization room: live-sync signals (utils/liveSync.js), no data
      if (socket.user?.organization) {
        socket.join(`org:${socket.user.organization.toString()}`);
      }

      // The JWT is checked when the socket opens: close it when the token
      // expires, so a connection never outlives its session
      if (socket.tokenExp) {
        const ms = socket.tokenExp * 1000 - Date.now();
        const timer = setTimeout(() => socket.disconnect(true), Math.max(ms, 0));
        timer.unref?.();
        socket.on("disconnect", () => clearTimeout(timer));
      }

      // Presence: someone is "left" only when none of their tabs remain in the room
      const announceLeft = async (projectId) => {
        const userId = socket.user._id.toString();
        try {
          const sockets = await io.in(`project:${projectId}`).fetchSockets();
          if (sockets.some((s) => s.id !== socket.id && s.data.userId === userId)) return;
        } catch {}
        const now = new Date();
        User.findByIdAndUpdate(socket.user._id, { lastSeen: now }).catch(() => {});
        socket.to(`project:${projectId}`).emit("presence:left", {
          userId,
          lastSeen: now.toISOString(),
        });
      };

      socket.on("join:project", async (projectId) => {
        // Only project members (or admins of the project's org) may join its room
        try {
          if (!mongoose.isValidObjectId(projectId)) return;
          if (socket.rooms.has(`project:${projectId}`)) return;
          const project = await Project.findById(projectId).select(
            "owner members memberAccess organization workspace",
          );
          if (!project || !(await resolveAccessAsync(socket.user, project)).allowed) return;
        } catch {
          return;
        }
        // Pin events carry technical details (console errors, requests) that
        // org guests don't get: they listen in a sub-room that receives pins
        // without them (utils/realtime.js emitPin)
        const audience = socket.user.role === "guest" ? "guests" : "team";
        socket.join([`project:${projectId}`, `project:${projectId}:${audience}`]);
        socket.data.projectId = projectId;

        // Broadcast to others that this user is online
        socket.to(`project:${projectId}`).emit("presence:joined", {
          userId: socket.user._id.toString(),
          name: socket.user.name,
        });

        // Send current online user list to the newly joined user (all instances)
        try {
          const sockets = await io.in(`project:${projectId}`).fetchSockets();
          const onlineUserIds = [
            ...new Set(sockets.map((s) => s.data.userId).filter(Boolean)),
          ];
          socket.emit("presence:online", { userIds: onlineUserIds });
        } catch (err) {
          console.error("presence lookup failed:", err.message);
        }
      });

      socket.on("leave:project", async (projectId) => {
        if (!socket.rooms.has(`project:${projectId}`)) return;
        socket.leave(`project:${projectId}`);
        socket.leave(`project:${projectId}:team`);
        socket.leave(`project:${projectId}:guests`);
        if (socket.data.projectId === projectId) socket.data.projectId = null;
        await announceLeft(projectId);
      });

      socket.on("disconnect", () => {
        const projectId = socket.data.projectId;
        if (projectId) announceLeft(projectId);
      });
    });

    // Make io accessible to controllers via req.app.get('io')
    app.set("io", io);
    require("./utils/liveSync").setIo(io);

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });

    // Admin accounts that predate AdminUser move out of the customer users
    require("./utils/migrateAdmins").migrateLegacyAdmins().catch((err) =>
      console.error("[admins] moving legacy admin accounts failed:", err),
    );
    // Website thumbnails still pointing at mshots are saved with the file storage
    // provider (one worker in cluster mode)
    if (!process.env.CLUSTER_WORKERS || require("cluster").worker?.id === 1) {
      require("./utils/websiteThumbnail").backfillWebsiteThumbnails().catch((err) =>
        console.error("[thumbnails] backfill failed:", err),
      );
      // Document projects get a small WebP card thumbnail (PDF page 1 / image)
      require("./utils/documentThumbnail").backfillDocumentThumbnails().catch((err) =>
        console.error("[thumbnails] document backfill failed:", err),
      );
    }
    // Client approvals were removed: their plan switch is now hasDeadlines
    require("./utils/migrateDeadlineFlag").migrateDeadlineFlag().catch((err) =>
      console.error("[migrate] hasApprovals -> hasDeadlines failed:", err),
    );
    // Workspace review links were retired: turn off the ones still on
    require("./utils/retireWorkspaceLinks").retireWorkspaceLinks().catch((err) =>
      console.error("[migrate] retiring workspace review links failed:", err),
    );

    // First workspaces called "General" get their organization's name (once)
    require("./utils/nameDefaultWorkspaces").nameDefaultWorkspaces().catch((err) =>
      console.error("[migrate] naming default workspaces failed:", err),
    );

    // Background jobs: email batches (Redis only) and daily billing/trials
    startEmailWorker();
    startBillingScheduler().catch((err) =>
      console.error("[billing] scheduler failed to start:", err),
    );

    // Graceful shutdown: stop accepting connections, send queued emails, close DB.
    let shuttingDown = false;
    const shutdown = async (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`${signal} received, shutting down...`);
      setTimeout(() => process.exit(1), 10000).unref();
      try {
        io.close();
        await new Promise((resolve) => server.close(resolve));
        await flushAll();
        await stopBillingScheduler();
        await closeRedis();
        await mongoose.disconnect();
        await Sentry.close(2000);
      } catch (err) {
        console.error("Error during shutdown:", err);
      }
      process.exit(0);
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB:", err.message);
    process.exit(1);
  });
