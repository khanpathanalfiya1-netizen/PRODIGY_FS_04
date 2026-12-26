// Real-Time Communication Channel across open tabs/windows
const channel = new BroadcastChannel("pulse_chat_realtime");

let currentUser = "";
let activeChat = "room:General"; // Format: "room:RoomName" or "dm:User1_User2"

// DOM Elements
const loginScreen = document.getElementById("login-screen");
const chatApp = document.getElementById("chat-app");
const joinForm = document.getElementById("join-form");
const usernameInput = document.getElementById("username-input");
const currentUserBadge = document.getElementById("current-user-badge");
const roomList = document.getElementById("room-list");
const onlineUsersList = document.getElementById("online-users-list");
const chatTitle = document.getElementById("chat-title");
const chatSubtitle = document.getElementById("chat-subtitle");
const messagesBox = document.getElementById("messages-box");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const fileInput = document.getElementById("file-input");

// Helper: Generate consistent Private Chat ID between two users
function getPrivateChatId(userA, userB) {
  return "dm:" + [userA, userB].sort().join("_");
}

// Join Chat Handler
joinForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = usernameInput.value.trim();
  if (!name) return;

  currentUser = name;
  currentUserBadge.textContent = `● ${currentUser}`;

  // Register user in active list
  addOnlineUser(currentUser);
  channel.postMessage({ type: "USER_JOINED", user: currentUser });

  loginScreen.classList.add("hidden");
  chatApp.classList.remove("hidden");

  renderOnlineUsers();
  renderMessages();
});

// Manage Online Users in localStorage
function getOnlineUsers() {
  return JSON.parse(localStorage.getItem("pulseOnlineUsers")) || [];
}

function addOnlineUser(user) {
  const users = getOnlineUsers();
  if (!users.includes(user)) {
    users.push(user);
    localStorage.setItem("pulseOnlineUsers", JSON.stringify(users));
  }
}

function removeOnlineUser(user) {
  const users = getOnlineUsers().filter(u => u !== user);
  localStorage.setItem("pulseOnlineUsers", JSON.stringify(users));
}

function renderOnlineUsers() {
  const users = getOnlineUsers().filter(u => u !== currentUser);
  onlineUsersList.innerHTML = "";

  if (users.length === 0) {
    onlineUsersList.innerHTML = `<li style="color:#94a3b8; font-size:12px; cursor:default;">Open another tab to test live chat!</li>`;
    return;
  }

  users.forEach(user => {
    const dmId = getPrivateChatId(currentUser, user);
    const li = document.createElement("li");
    li.dataset.chat = dmId;
    if (activeChat === dmId) li.classList.add("active");
    li.innerHTML = `<span class="online-dot"></span> ${user}`;
    li.addEventListener("click", () => switchChat(dmId, `@ ${user}`, "Private Conversation • End-to-end live"));
    onlineUsersList.appendChild(li);
  });
}

// Switch between Chat Rooms and Private Chats
function switchChat(chatId, title, subtitle) {
  activeChat = chatId;
  chatTitle.textContent = title;
  chatSubtitle.textContent = subtitle;

  // Update active highlight in sidebar
  document.querySelectorAll(".sidebar li").forEach(item => {
    item.classList.toggle("active", item.dataset.chat === chatId);
  });

  renderMessages();
}

// Room Click Listeners
roomList.querySelectorAll("li").forEach(li => {
  li.addEventListener("click", () => {
    switchChat(li.dataset.chat, li.textContent, "Public Room • Real-time connected");
  });
});

// Chat History Storage
function getChatHistory() {
  return JSON.parse(localStorage.getItem("pulseChatHistory")) || {};
}

function saveMessageToHistory(chatId, msgObj) {
  const history = getChatHistory();
  if (!history[chatId]) history[chatId] = [];
  history[chatId].push(msgObj);
  localStorage.setItem("pulseChatHistory", JSON.stringify(history));
}

// Render Messages for Active Room/DM
function renderMessages() {
  const history = getChatHistory();
  const msgs = history[activeChat] || [];
  messagesBox.innerHTML = "";

  if (msgs.length === 0) {
    messagesBox.innerHTML = `<p style="text-align:center; color:#94a3b8; font-size:13px; margin-top:20px;">No messages yet. Say hello!</p>`;
    return;
  }

  msgs.forEach(m => {
    const isMe = m.sender === currentUser;
    const div = document.createElement("div");
    div.className = `msg ${isMe ? "sent" : "received"}`;
    div.innerHTML = `
      <div class="msg-meta">${isMe ? "You" : m.sender} • ${m.time}</div>
      ${m.text ? `<div>${m.text}</div>` : ""}
      ${m.image ? `<img src="${m.image}" alt="Shared attachment">` : ""}
    `;
    messagesBox.appendChild(div);
  });

  messagesBox.scrollTop = messagesBox.scrollHeight;
}

// Send Text Message
messageForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  sendMessage({ text, image: null });
  messageInput.value = "";
});

// Send Multimedia Image Attachment
fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    sendMessage({ text: "", image: reader.result });
    fileInput.value = "";
  };
  reader.readAsDataURL(file);
});

function sendMessage({ text, image }) {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const msgObj = {
    sender: currentUser,
    text,
    image,
    time
  };

  saveMessageToHistory(activeChat, msgObj);
  renderMessages();

  // Broadcast immediately to all other open tabs
  channel.postMessage({
    type: "NEW_MESSAGE",
    chatId: activeChat,
    message: msgObj
  });
}

// Listen for Real-Time Events from Other Tabs
channel.onmessage = (event) => {
  const data = event.data;

  if (data.type === "USER_JOINED" || data.type === "USER_LEFT") {
    renderOnlineUsers();
  }

  if (data.type === "NEW_MESSAGE") {
    if (data.chatId === activeChat) {
      renderMessages();
    }
  }
};

// Clear Current Room History
document.getElementById("clear-history-btn").addEventListener("click", () => {
  const history = getChatHistory();
  delete history[activeChat];
  localStorage.setItem("pulseChatHistory", JSON.stringify(history));
  renderMessages();
});

// Leave Chat & Clean Up Presence
document.getElementById("leave-btn").addEventListener("click", () => {
  removeOnlineUser(currentUser);
  channel.postMessage({ type: "USER_LEFT", user: currentUser });
  location.reload();
});

window.addEventListener("beforeunload", () => {
  if (currentUser) {
    removeOnlineUser(currentUser);
    channel.postMessage({ type: "USER_LEFT", user: currentUser });
  }
});
