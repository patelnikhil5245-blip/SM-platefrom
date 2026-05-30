const state = {
  currentUser: null,
  posts: [],
  users: []
};

const sessionArea = document.querySelector("#sessionArea");
const authPanel = document.querySelector("#authPanel");
const loginTab = document.querySelector("#loginTab");
const registerTab = document.querySelector("#registerTab");
const loginForm = document.querySelector("#loginForm");
const registerForm = document.querySelector("#registerForm");
const postForm = document.querySelector("#postForm");
const feed = document.querySelector("#feed");
const peopleList = document.querySelector("#peopleList");
const statusBox = document.querySelector("#status");
const composerAvatar = document.querySelector("#composerAvatar");
const charCount = document.querySelector("#charCount");

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong.");
  }
  return data;
}

function setStatus(message, type = "info") {
  statusBox.textContent = message;
  statusBox.style.color = type === "error" ? "#dc2626" : "#657084";
  if (message) {
    window.setTimeout(() => {
      if (statusBox.textContent === message) statusBox.textContent = "";
    }, 3200);
  }
}

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join("");
}

function timeAgo(value) {
  const seconds = Math.floor((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function avatar(user) {
  return `<div class="avatar" style="background:${user.avatarColor}">${escapeHtml(initials(user.name))}</div>`;
}

function isFollowing(userId) {
  const me = state.users.find(user => user.id === state.currentUser?.id);
  const fullMe = me || state.currentUser;
  return Boolean(fullMe?.following?.includes?.(userId));
}

function renderSession() {
  if (!state.currentUser) {
    sessionArea.innerHTML = "<span>Not signed in</span>";
    authPanel.classList.remove("hidden");
    postForm.classList.add("locked");
    composerAvatar.textContent = "?";
    composerAvatar.style.background = "#64748b";
    return;
  }

  authPanel.classList.add("hidden");
  composerAvatar.textContent = initials(state.currentUser.name);
  composerAvatar.style.background = state.currentUser.avatarColor;
  sessionArea.innerHTML = `
    <span>Signed in as <strong>@${state.currentUser.username}</strong></span>
    <button class="ghost" id="logoutButton" type="button">Logout</button>
  `;
  document.querySelector("#logoutButton").addEventListener("click", logout);
}

function renderPeople() {
  peopleList.innerHTML = state.users.map(user => {
    const isMe = state.currentUser?.id === user.id;
    const followed = isFollowing(user.id);
    return `
      <article class="person">
        ${avatar(user)}
        <div class="person-body">
          <h3>${escapeHtml(user.name)}</h3>
          <span class="username">@${escapeHtml(user.username)}</span>
          <p>${escapeHtml(user.bio)}</p>
          <div class="person-stats">
            <span>${user.followersCount} followers</span>
            <span>${user.followingCount} following</span>
          </div>
          ${state.currentUser && !isMe ? `
            <button class="${followed ? "secondary" : "primary"} follow-button" data-id="${user.id}" type="button">
              ${followed ? "Following" : "Follow"}
            </button>
          ` : ""}
        </div>
      </article>
    `;
  }).join("");

  document.querySelectorAll(".follow-button").forEach(button => {
    button.addEventListener("click", () => toggleFollow(button.dataset.id));
  });
}

function renderFeed() {
  if (!state.posts.length) {
    feed.innerHTML = '<div class="empty">No posts yet. Be the first to share an update.</div>';
    return;
  }

  feed.innerHTML = state.posts.map(post => {
    const liked = post.likes.includes(state.currentUser?.id);
    return `
      <article class="post" data-post-id="${post.id}">
        <div class="post-head">
          <div class="post-author">
            ${avatar(post.author)}
            <div>
              <h3>${escapeHtml(post.author.name)}</h3>
              <div class="post-meta">
                <span class="username">@${escapeHtml(post.author.username)}</span>
                <span class="time">&nbsp;• ${timeAgo(post.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>
        <p class="post-body">${escapeHtml(post.body)}</p>
        <div class="post-actions">
          <button class="secondary like-button ${liked ? "liked" : ""}" data-id="${post.id}" type="button">
            ${liked ? "Liked" : "Like"} · ${post.likes.length}
          </button>
          <span class="hint">${post.comments.length} comments</span>
        </div>
        <div class="comments">
          ${post.comments.map(comment => `
            <div class="comment">
              <div class="comment-meta">
                <strong>${escapeHtml(comment.author.name)}</strong>
                <span class="time">&nbsp;• ${timeAgo(comment.createdAt)}</span>
              </div>
              <p>${escapeHtml(comment.body)}</p>
            </div>
          `).join("")}
          ${state.currentUser ? `
            <form class="comment-form" data-id="${post.id}">
              <input name="body" maxlength="160" placeholder="Write a comment..." required>
              <button class="secondary" type="submit">Comment</button>
            </form>
          ` : '<p class="hint">Sign in to comment.</p>'}
        </div>
      </article>
    `;
  }).join("");

  document.querySelectorAll(".like-button").forEach(button => {
    button.addEventListener("click", () => toggleLike(button.dataset.id));
  });
  document.querySelectorAll(".comment-form").forEach(form => {
    form.addEventListener("submit", submitComment);
  });
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function render() {
  renderSession();
  renderPeople();
  renderFeed();
}

async function loadFeed() {
  const data = await api("/api/feed");
  state.currentUser = data.currentUser;
  state.posts = data.posts;
  state.users = data.users;
  render();
}

async function login(event) {
  event.preventDefault();
  const formData = new FormData(loginForm);
  try {
    const data = await api("/api/login", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(formData))
    });
    state.currentUser = data.user;
    setStatus("Signed in successfully.");
    await loadFeed();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function register(event) {
  event.preventDefault();
  const formData = new FormData(registerForm);
  try {
    const data = await api("/api/register", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(formData))
    });
    state.currentUser = data.user;
    registerForm.reset();
    setStatus("Account created.");
    await loadFeed();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function logout() {
  await api("/api/logout", { method: "POST" });
  state.currentUser = null;
  setStatus("Signed out.");
  await loadFeed();
}

async function createPost(event) {
  event.preventDefault();
  if (!state.currentUser) {
    setStatus("Please sign in to create a post.", "error");
    return;
  }
  const body = new FormData(postForm).get("body");
  try {
    await api("/api/posts", {
      method: "POST",
      body: JSON.stringify({ body })
    });
    postForm.reset();
    charCount.textContent = "0 / 280";
    await loadFeed();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function toggleLike(postId) {
  if (!state.currentUser) {
    setStatus("Please sign in to like posts.", "error");
    return;
  }
  await api(`/api/posts/${postId}/like`, { method: "POST" });
  await loadFeed();
}

async function submitComment(event) {
  event.preventDefault();
  const postId = event.currentTarget.dataset.id;
  const body = new FormData(event.currentTarget).get("body");
  try {
    await api(`/api/posts/${postId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body })
    });
    await loadFeed();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

async function toggleFollow(userId) {
  try {
    await api(`/api/users/${userId}/follow`, { method: "POST" });
    await loadFeed();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

loginTab.addEventListener("click", () => {
  loginTab.classList.add("active");
  registerTab.classList.remove("active");
  loginForm.classList.remove("hidden");
  registerForm.classList.add("hidden");
});

registerTab.addEventListener("click", () => {
  registerTab.classList.add("active");
  loginTab.classList.remove("active");
  registerForm.classList.remove("hidden");
  loginForm.classList.add("hidden");
});

loginForm.addEventListener("submit", login);
registerForm.addEventListener("submit", register);
postForm.addEventListener("submit", createPost);
postForm.body.addEventListener("input", () => {
  charCount.textContent = `${postForm.body.value.length} / 280`;
});

loadFeed().catch(error => setStatus(error.message, "error"));
