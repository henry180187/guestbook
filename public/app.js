// ============================================================
//  公開留言板 — app.js
//  後端: Firebase Realtime Database（無需伺服器）
// ============================================================

// ── Firebase 設定（請換成你自己的設定值） ──────────────────────
// 步驟：Firebase Console → 你的專案 → 專案設定 → 你的應用程式 → SDK 設定
const FIREBASE_CONFIG = {
    apiKey:            "YOUR_API_KEY",
    authDomain:        "YOUR_PROJECT_ID.firebaseapp.com",
    databaseURL:       "https://YOUR_PROJECT_ID-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId:         "YOUR_PROJECT_ID",
    storageBucket:     "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId:             "YOUR_APP_ID"
};

// ── Firebase 初始化 ───────────────────────────────────────────
firebase.initializeApp(FIREBASE_CONFIG);
const db       = firebase.database();
const MESSAGES_REF = db.ref('messages');

// ── DOM References ────────────────────────────────────────────
const msgForm      = document.getElementById('message-form');
const usernameEl   = document.getElementById('username');
const contentEl    = document.getElementById('content');
const submitBtn    = document.getElementById('submit-btn');
const messagesList = document.getElementById('messages-list');
const msgCount     = document.getElementById('msg-count');
const searchInput  = document.getElementById('search-input');
const siteUrlEl    = document.getElementById('lan-url');
const qrCanvas     = document.getElementById('qr-canvas');
const copyBtn      = document.getElementById('copy-btn');
const toast        = document.getElementById('toast');

let allMessages = [];

// ── Lucide Icons Bootstrap ────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
});

// ============================================================
//  SITE URL & QR CODE
// ============================================================
function loadSiteInfo() {
    const siteUrl = window.location.href.replace(/\/$/, '');
    siteUrlEl.textContent = siteUrl;

    // 產生 QR Code
    if (window.QRCode && qrCanvas && siteUrl) {
        QRCode.toCanvas(qrCanvas, siteUrl, {
            width: 90,
            margin: 1,
            color: { dark: '#1a1a2e', light: '#ffffff' }
        }, (err) => {
            if (err) console.warn('QR Code generation failed:', err);
        });
    }

    // 更新 badge 顯示為「公開網站」
    const badge = document.querySelector('.status-badge');
    if (badge) {
        badge.innerHTML = '<span class="pulse-dot"></span> 公開留言板 🌐';
        badge.style.color = '#10b981';
        badge.style.background = 'rgba(16, 185, 129, 0.1)';
    }

    // 更新邀請文字
    const inviteTitle = document.querySelector('.lan-info-text h3');
    if (inviteTitle) inviteTitle.textContent = '邀請好友一起留言 🚀';

    const inviteDesc = document.querySelector('.lan-info-text p');
    if (inviteDesc) inviteDesc.textContent = '分享以下網址，讓大家一起參與留言！';
}

// ── Copy URL Button ───────────────────────────────────────────
copyBtn.addEventListener('click', () => {
    const url = siteUrlEl.textContent;
    if (url) {
        navigator.clipboard.writeText(url)
            .then(() => showToast('✅ 網址已複製到剪貼簿！', 'success'))
            .catch(() => {
                const ta = document.createElement('textarea');
                ta.value = url;
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
                showToast('✅ 網址已複製到剪貼簿！', 'success');
            });
    }
});

// ============================================================
//  FIREBASE REALTIME LISTENER
// ============================================================
function startListening() {
    // 即時監聽新留言（依時間戳排序，取最新 200 則）
    MESSAGES_REF.orderByChild('timestamp').limitToLast(200).on('value', (snapshot) => {
        const data = snapshot.val();
        if (!data) {
            allMessages = [];
        } else {
            // 轉換成陣列並倒序（最新在前）
            allMessages = Object.values(data).sort((a, b) => b.timestamp - a.timestamp);
        }
        renderMessages(allMessages);
    }, (err) => {
        console.error('Firebase listener error:', err);
        showToast('❌ 無法連接留言資料庫，請稍後再試', 'error');
    });
}

// ============================================================
//  MESSAGE RENDERING
// ============================================================
function renderMessages(messages) {
    const query = searchInput.value.trim().toLowerCase();
    const filtered = query
        ? messages.filter(m =>
            m.username.toLowerCase().includes(query) ||
            m.content.toLowerCase().includes(query))
        : messages;

    msgCount.textContent = filtered.length;

    if (filtered.length === 0) {
        messagesList.innerHTML = `
            <div class="empty-state">
                <i data-lucide="message-circle-off"></i>
                <p>${query ? '沒有符合搜尋結果的留言' : '目前還沒有任何留言，來當第一個吧！'}</p>
            </div>`;
        if (window.lucide) lucide.createIcons();
        return;
    }

    messagesList.innerHTML = filtered
        .map((msg, index) => createCardHTML(msg, index))
        .join('');

    if (window.lucide) lucide.createIcons();
}

function createCardHTML(msg, index) {
    const timeStr  = formatTime(msg.timestamp);
    const safeUser = escapeHTML(msg.username);
    const safeText = escapeHTML(msg.content);
    const avatar   = escapeHTML(msg.avatar || '🐱');
    const color    = sanitizeColor(msg.color);

    return `
        <div class="message-card ${color}"
             style="animation-delay: ${Math.min(index * 0.04, 0.4)}s;"
             role="article"
             aria-label="來自 ${safeUser} 的留言">
            <div class="card-header">
                <div class="card-avatar" aria-hidden="true">${avatar}</div>
                <div class="card-user-info">
                    <span class="card-username">${safeUser}</span>
                    <span class="card-time" title="${new Date(msg.timestamp).toLocaleString('zh-TW')}">
                        ${timeStr}
                    </span>
                </div>
            </div>
            <div class="card-body">${safeText}</div>
        </div>`;
}

// ============================================================
//  FORM SUBMISSION → Firebase
// ============================================================
msgForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const username = usernameEl.value.trim();
    const content  = contentEl.value.trim();
    const avatar   = document.querySelector('input[name="avatar"]:checked')?.value || '🐱';
    const color    = document.querySelector('input[name="color"]:checked')?.value  || 'gradient-purple';

    if (!username || !content) {
        showToast('⚠️ 請填寫使用者名稱與留言內容', 'warning');
        return;
    }

    if (username.length > 50 || content.length > 1000) {
        showToast('⚠️ 名稱或留言超過字數限制', 'warning');
        return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>傳送中...</span>';

    try {
        const newMsg = {
            username:  username.substring(0, 50),
            content:   content.substring(0, 1000),
            avatar:    avatar.substring(0, 10),
            color:     color.substring(0, 30),
            timestamp: Date.now()
        };

        // 寫入 Firebase（push 會自動產生唯一 ID）
        await MESSAGES_REF.push(newMsg);

        contentEl.value = '';
        showToast('🎉 留言發佈成功！', 'success');

    } catch (err) {
        console.error('Firebase write error:', err);
        showToast('❌ 留言傳送失敗，請稍後再試', 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<span>送出留言</span><i data-lucide="send"></i>';
        if (window.lucide) lucide.createIcons();
    }
});

// ============================================================
//  SEARCH
// ============================================================
searchInput.addEventListener('input', () => {
    renderMessages(allMessages);
});

// ============================================================
//  TOAST NOTIFICATION
// ============================================================
let toastTimer = null;
function showToast(message, type = 'info') {
    const colors = {
        success: '#10b981',
        warning: '#f59e0b',
        error:   '#ef4444',
        info:    '#6366f1'
    };

    toast.textContent = message;
    toast.style.borderLeft = `4px solid ${colors[type] || colors.info}`;
    toast.classList.add('show');

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
}

// ============================================================
//  UTILITIES
// ============================================================
function escapeHTML(str) {
    if (typeof str !== 'string') return '';
    return str
        .replace(/&/g,  '&amp;')
        .replace(/</g,  '&lt;')
        .replace(/>/g,  '&gt;')
        .replace(/"/g,  '&quot;')
        .replace(/'/g,  '&#039;');
}

function sanitizeColor(color) {
    const allowed = ['gradient-purple', 'gradient-blue', 'gradient-sunset', 'gradient-emerald', 'gradient-dark'];
    return allowed.includes(color) ? color : 'gradient-purple';
}

function formatTime(ts) {
    const now   = Date.now();
    const diff  = now - ts;
    const mins  = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days  = Math.floor(diff / 86400000);

    if (diff  < 30000) return '剛剛';
    if (mins  < 60)    return `${mins} 分鐘前`;
    if (hours < 24)    return `${hours} 小時前`;
    if (days  < 7)     return `${days} 天前`;

    return new Date(ts).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' });
}

// ============================================================
//  INIT
// ============================================================
function init() {
    loadSiteInfo();
    startListening();  // Firebase 即時監聽（無需輪詢）
}

init();
