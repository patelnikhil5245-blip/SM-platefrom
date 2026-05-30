const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3001;
const PUBLIC_DIR = path.join(__dirname, "public");
const DB_FILE = path.join(__dirname, "database.json");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

function starterData() {
  return {
    users: [
      {
        id: "u1",
        name: "Aarav Mehta",
        username: "aarav",
        bio: "Frontend learner building clean interfaces.",
        avatarColor: "#2563eb",
        passwordHash: hashPassword("password123"),
        following: ["u2"]
      },
      {
        id: "u2",
        name: "Nisha Rao",
        username: "nisha",
        bio: "Sharing notes on JavaScript, design, and campus projects.",
        avatarColor: "#dc2626",
        passwordHash: hashPassword("password123"),
        following: ["u1"]
      },
      {
        id: "u3",
        name: "Kabir Shah",
        username: "kabir",
        bio: "Backend enthusiast. Coffee, APIs, repeat.",
        avatarColor: "#059669",
        passwordHash: hashPassword("password123"),
        following: []
      }
    ],
    posts: [
      {
        id: "p1",
        userId: "u2",
        body: "Finished a responsive profile page today. Small progress still counts.",
        createdAt: new Date(Date.now() - 1000 * 60 * 70).toISOString()
      },
      {
        id: "p2",
        userId: "u1",
        body: "Working on a mini social media app with posts, comments, likes, and follows.",
        createdAt: new Date(Date.now() - 1000 * 60 * 25).toISOString()
      }
    ],
    likes: [
      { id: "l1", postId: "p1", userId: "u1", createdAt: new Date(Date.now() - 1000 * 60 * 50).toISOString() },
      { id: "l2", postId: "p2", userId: "u2", createdAt: new Date(Date.now() - 1000 * 60 * 22).toISOString() },
      { id: "l3", postId: "p2", userId: "u3", createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString() }
    ],
    comments: [
      {
        id: "c1",
        postId: "p1",
        userId: "u1",
        body: "Looks great. The spacing is very neat.",
        createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString()
      }
    ],
    sessions: {}
  };
}

function hashPassword(password) {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function readDb() {
  if (!fs.existsSync(DB_FILE)) {
    writeDb(starterData());
  }
  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  const normalized = normalizeDb(db);
  if (normalized.changed) {
    writeDb(normalized.db);
  }
  return normalized.db;
}

function writeDb(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function normalizeDb(db) {
  let changed = false;
  db.likes = db.likes || [];
  db.comments = db.comments || [];
  db.sessions = db.sessions || {};

  db.posts = db.posts.map(post => {
    const nextPost = { ...post };
    if (Array.isArray(post.likes)) {
      post.likes.forEach(userId => {
        const exists = db.likes.some(like => like.postId === post.id && like.userId === userId);
        if (!exists) {
          db.likes.push({
            id: crypto.randomUUID(),
            postId: post.id,
            userId,
            createdAt: post.createdAt
          });
        }
      });
      delete nextPost.likes;
      changed = true;
    }

    if (Array.isArray(post.comments)) {
      post.comments.forEach(comment => {
        const exists = db.comments.some(savedComment => savedComment.id === comment.id);
        if (!exists) {
          db.comments.push({
            ...comment,
            postId: post.id
          });
        }
      });
      delete nextPost.comments;
      changed = true;
    }

    return nextPost;
  });

  return { db, changed };
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body is too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function getSessionUser(req, db) {
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/(?:^|;\s*)sessionId=([^;]+)/);
  if (!match) return null;
  const sessionId = decodeURIComponent(match[1]);
  const userId = db.sessions[sessionId];
  return db.users.find(user => user.id === userId) || null;
}

function publicUser(user, db) {
  const followers = db.users.filter(candidate => candidate.following.includes(user.id)).length;
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    bio: user.bio,
    avatarColor: user.avatarColor,
    following: user.following,
    followingCount: user.following.length,
    followersCount: followers
  };
}

function decoratePost(post, db) {
  const author = db.users.find(user => user.id === post.userId);
  const postLikes = db.likes.filter(like => like.postId === post.id);
  const postComments = db.comments
    .filter(comment => comment.postId === post.id)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  return {
    ...post,
    likes: postLikes.map(like => like.userId),
    author: publicUser(author, db),
    comments: postComments.map(comment => ({
      ...comment,
      author: publicUser(db.users.find(user => user.id === comment.userId), db)
    }))
  };
}

function requireUser(req, res, db) {
  const user = getSessionUser(req, db);
  if (!user) {
    sendJson(res, 401, { error: "Please sign in first." });
    return null;
  }
  return user;
}

function cleanText(value, maxLength) {
  return String(value || "").trim().slice(0, maxLength);
}

async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const db = readDb();

  try {
    if (req.method === "GET" && url.pathname === "/api/me") {
      const user = getSessionUser(req, db);
      sendJson(res, 200, { user: user ? publicUser(user, db) : null });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/register") {
      const body = await parseBody(req);
      const name = cleanText(body.name, 60);
      const username = cleanText(body.username, 24).toLowerCase().replace(/[^a-z0-9_]/g, "");
      const password = String(body.password || "");

      if (!name || username.length < 3 || password.length < 6) {
        sendJson(res, 400, { error: "Use a name, a 3+ character username, and a 6+ character password." });
        return;
      }
      if (db.users.some(user => user.username === username)) {
        sendJson(res, 409, { error: "That username is already taken." });
        return;
      }

      const colors = ["#2563eb", "#dc2626", "#059669", "#7c3aed", "#ea580c", "#0891b2"];
      const user = {
        id: crypto.randomUUID(),
        name,
        username,
        bio: "New here and ready to share updates.",
        avatarColor: colors[Math.floor(Math.random() * colors.length)],
        passwordHash: hashPassword(password),
        following: []
      };
      db.users.push(user);
      const sessionId = crypto.randomUUID();
      db.sessions[sessionId] = user.id;
      writeDb(db);
      res.setHeader("Set-Cookie", `sessionId=${sessionId}; HttpOnly; Path=/; SameSite=Lax`);
      sendJson(res, 201, { user: publicUser(user, db) });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/login") {
      const body = await parseBody(req);
      const username = cleanText(body.username, 24).toLowerCase();
      const user = db.users.find(candidate => candidate.username === username);
      if (!user || user.passwordHash !== hashPassword(String(body.password || ""))) {
        sendJson(res, 401, { error: "Invalid username or password." });
        return;
      }
      const sessionId = crypto.randomUUID();
      db.sessions[sessionId] = user.id;
      writeDb(db);
      res.setHeader("Set-Cookie", `sessionId=${sessionId}; HttpOnly; Path=/; SameSite=Lax`);
      sendJson(res, 200, { user: publicUser(user, db) });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/logout") {
      const cookie = req.headers.cookie || "";
      const match = cookie.match(/(?:^|;\s*)sessionId=([^;]+)/);
      if (match) delete db.sessions[decodeURIComponent(match[1])];
      writeDb(db);
      res.setHeader("Set-Cookie", "sessionId=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax");
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/feed") {
      const currentUser = getSessionUser(req, db);
      const posts = [...db.posts]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .map(post => decoratePost(post, db));
      sendJson(res, 200, {
        currentUser: currentUser ? publicUser(currentUser, db) : null,
        posts,
        users: db.users.map(user => publicUser(user, db))
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/posts") {
      const user = requireUser(req, res, db);
      if (!user) return;
      const body = await parseBody(req);
      const text = cleanText(body.body, 280);
      if (!text) {
        sendJson(res, 400, { error: "Post text cannot be empty." });
        return;
      }
      const post = {
        id: crypto.randomUUID(),
        userId: user.id,
        body: text,
        createdAt: new Date().toISOString()
      };
      db.posts.push(post);
      writeDb(db);
      sendJson(res, 201, { post: decoratePost(post, db) });
      return;
    }

    const likeMatch = url.pathname.match(/^\/api\/posts\/([^/]+)\/like$/);
    if (req.method === "POST" && likeMatch) {
      const user = requireUser(req, res, db);
      if (!user) return;
      const post = db.posts.find(candidate => candidate.id === likeMatch[1]);
      if (!post) {
        sendJson(res, 404, { error: "Post not found." });
        return;
      }
      const existingLike = db.likes.find(like => like.postId === post.id && like.userId === user.id);
      if (existingLike) {
        db.likes = db.likes.filter(like => like.id !== existingLike.id);
      } else {
        db.likes.push({
          id: crypto.randomUUID(),
          postId: post.id,
          userId: user.id,
          createdAt: new Date().toISOString()
        });
      }
      writeDb(db);
      sendJson(res, 200, { post: decoratePost(post, db) });
      return;
    }

    const commentMatch = url.pathname.match(/^\/api\/posts\/([^/]+)\/comments$/);
    if (req.method === "POST" && commentMatch) {
      const user = requireUser(req, res, db);
      if (!user) return;
      const post = db.posts.find(candidate => candidate.id === commentMatch[1]);
      if (!post) {
        sendJson(res, 404, { error: "Post not found." });
        return;
      }
      const body = await parseBody(req);
      const text = cleanText(body.body, 160);
      if (!text) {
        sendJson(res, 400, { error: "Comment cannot be empty." });
        return;
      }
      db.comments.push({
        id: crypto.randomUUID(),
        postId: post.id,
        userId: user.id,
        body: text,
        createdAt: new Date().toISOString()
      });
      writeDb(db);
      sendJson(res, 201, { post: decoratePost(post, db) });
      return;
    }

    const followMatch = url.pathname.match(/^\/api\/users\/([^/]+)\/follow$/);
    if (req.method === "POST" && followMatch) {
      const user = requireUser(req, res, db);
      if (!user) return;
      const target = db.users.find(candidate => candidate.id === followMatch[1]);
      if (!target || target.id === user.id) {
        sendJson(res, 400, { error: "That user cannot be followed." });
        return;
      }
      if (user.following.includes(target.id)) {
        user.following = user.following.filter(id => id !== target.id);
      } else {
        user.following.push(target.id);
      }
      writeDb(db);
      sendJson(res, 200, {
        currentUser: publicUser(user, db),
        users: db.users.map(candidate => publicUser(candidate, db))
      });
      return;
    }

    sendJson(res, 404, { error: "API route not found." });
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Server error." });
  }
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let filePath = path.normalize(decodeURIComponent(url.pathname));
  if (filePath === "/" || filePath === "\\") filePath = "/index.html";
  const absolutePath = path.join(PUBLIC_DIR, filePath);

  if (!absolutePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(absolutePath, (error, content) => {
    if (error) {
      fs.readFile(path.join(PUBLIC_DIR, "index.html"), (indexError, indexContent) => {
        if (indexError) {
          res.writeHead(404);
          res.end("Not found");
          return;
        }
        res.writeHead(200, { "Content-Type": mimeTypes[".html"] });
        res.end(indexContent);
      });
      return;
    }
    const extension = path.extname(absolutePath).toLowerCase();
    res.writeHead(200, { "Content-Type": mimeTypes[extension] || "application/octet-stream" });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) {
    handleApi(req, res);
  } else {
    serveStatic(req, res);
  }
});

server.on("error", error => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. The app is probably already running at http://localhost:${PORT}`);
    console.error("Close the existing server process or use a different PORT value.");
    process.exit(1);
  }

  throw error;
});

server.listen(PORT, () => {
  console.log(`Social media platform running at http://localhost:${PORT}`);
  console.log("Demo accounts: aarav/password123, nisha/password123, kabir/password123");
});
