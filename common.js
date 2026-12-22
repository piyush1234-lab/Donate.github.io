/*=========================================================
  GIFTBLOOM SHARED FRONTEND HELPERS (common.js)
=========================================================*/
(function (global) {
    "use strict";

    const API_URL = "https://script.google.com/macros/s/AKfycbyspj1ezHNVn6e0AFTDqhPNHJAnclSB9sbVCLeVOfRIla_RpWuBVJr7jViB1zm-RyD-/exec";

    const DEFAULT_GIFT_IMAGE =
        "data:image/svg+xml;charset=UTF-8," +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">' +
            '<defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#fff0f6"/><stop offset="100%" stop-color="#ffd6e7"/>' +
            '</linearGradient></defs>' +
            '<rect width="600" height="400" fill="url(#g)"/>' +
            '<text x="50%" y="48%" dominant-baseline="middle" text-anchor="middle" font-size="78">🎁</text>' +
            '<text x="50%" y="68%" dominant-baseline="middle" text-anchor="middle" font-family="Poppins, sans-serif" font-size="22" font-weight="600" fill="#c2185b">GiftBloom Campaign</text>' +
            '</svg>'
        );

    const DEFAULT_QR_IMAGE =
        "data:image/svg+xml;charset=UTF-8," +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">' +
            '<rect width="300" height="300" rx="16" fill="#fff5f9" stroke="#ffb6d0" stroke-width="4"/>' +
            '<text x="50%" y="46%" dominant-baseline="middle" text-anchor="middle" font-size="48">📱</text>' +
            '<text x="50%" y="65%" dominant-baseline="middle" text-anchor="middle" font-family="Poppins, sans-serif" font-size="16" font-weight="600" fill="#d81b60">QR Unavailable</text>' +
            '</svg>'
        );

    function escapeHtml(value) {
        if (value === null || value === undefined) return "";
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function escapeAttr(value) {
        return escapeHtml(value);
    }

    function safeUrl(url, fallback = "#") {
        const raw = String(url || "").trim();
        if (!raw) return fallback;
        if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(raw)) return raw;
        if (/^https?:\/\//i.test(raw)) return raw;
        if (/^[a-zA-Z0-9._/?#&=%()-]+$/.test(raw) && !/^(javascript|vbscript|data):/i.test(raw)) {
            return raw;
        }
        return fallback;
    }

    function safeJsonParse(raw, fallback = null) {
        if (!raw || typeof raw !== "string") return fallback;
        try {
            return JSON.parse(raw);
        } catch (e) {
            return fallback;
        }
    }

    function getDriveImageUrl(url, size = 1000, fallback = DEFAULT_GIFT_IMAGE) {
        const raw = String(url || "").trim();
        if (!raw) return fallback;
        if (/^data:image\//i.test(raw)) return raw;

        let fileId = "";
        const dMatch = raw.match(/\/file\/d\/([^/?]+)/i);
        const qMatch = raw.match(/[?&]id=([^&]+)/i);
        if (dMatch && dMatch[1]) {
            fileId = dMatch[1];
        } else if (raw.includes("drive.google.com") && qMatch && qMatch[1]) {
            fileId = qMatch[1];
        }

        if (fileId) {
            const safeSize = Number(size) > 0 ? Number(size) : 1000;
            return "https://drive.google.com/thumbnail?id=" + encodeURIComponent(fileId) + "&sz=w" + safeSize;
        }
        return safeUrl(raw, fallback);
    }

    function getAuthState() {
        const isPersistent = localStorage.getItem("isLoggedIn") === "true";
        const isSession = sessionStorage.getItem("isLoggedIn") === "true";
        const rawUser = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
        const user = safeJsonParse(rawUser, null);
        const token = String(
            (user && user.token) || localStorage.getItem("userToken") || sessionStorage.getItem("userToken") || ""
        ).trim();
        const userId = String((user && (user.userId || user.id)) || "").trim();
        const isLoggedIn = Boolean((isPersistent || isSession) && user && userId && token);
        return {
            isLoggedIn,
            user: user && typeof user === "object" ? user : null,
            token,
            userId
        };
    }

    function saveUserAuth(userObj, remember = true) {
        const primary = remember ? localStorage : sessionStorage;
        const secondary = remember ? sessionStorage : localStorage;
        secondary.removeItem("isLoggedIn");
        secondary.removeItem("currentUser");
        secondary.removeItem("isNewLogin");
        primary.setItem("isLoggedIn", "true");
        primary.setItem("currentUser", JSON.stringify(userObj));
    }

    function clearUserAuth() {
        [
            "isLoggedIn",
            "currentUser",
            "isNewLogin",
            "justSignedUp",
            "loggedInUser",
            "userToken",
            "userId",
            "welcomeToast",
            "showSignupWelcome"
        ].forEach((k) => {
            localStorage.removeItem(k);
            sessionStorage.removeItem(k);
        });
    }

    function clearCampaignDraft() {
        localStorage.removeItem("currentCampaign");
        localStorage.removeItem("campaignExpenses");
        localStorage.removeItem("selectedGiftImage");
        localStorage.removeItem("editCampaignId");
    }

    async function apiPost(action, data = {}) {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action, data })
        });
        const text = await response.text();
        let parsed = null;
        try {
            parsed = JSON.parse(text);
        } catch (e) {
            throw new Error("Server returned an unreadable response.");
        }
        if (!response.ok) {
            throw new Error((parsed && parsed.message) || ("Request failed (" + response.status + ")"));
        }
        return parsed;
    }

    function parseDateValue(val) {
        if (!val) return null;
        if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
        const s = String(val).trim();
        const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
        if (ymd) {
            return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
        }
        if (s.includes(",")) {
            const parts = s.split(",");
            const dp = parts[0].trim().split("/");
            if (dp.length === 3) {
                const tp = (parts[1] || "").trim().split(":");
                return new Date(
                    Number(dp[2]),
                    Number(dp[1]) - 1,
                    Number(dp[0]),
                    Number(tp[0]) || 0,
                    Number(tp[1]) || 0,
                    Number(tp[2]) || 0
                );
            }
        }
        const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
        if (dmy) {
            return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
        }
        const parsed = new Date(s);
        return isNaN(parsed.getTime()) ? null : parsed;
    }

    function daysLeftUntil(targetDateStr) {
        const end = parseDateValue(targetDateStr);
        if (!end) return null;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);
        return Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    }

    function initFloatingHearts(count = 16) {
        const container = document.querySelector(".hearts, .floating-hearts");
        if (!container || container.dataset.heartsReady === "true") return;
        container.dataset.heartsReady = "true";
        for (let i = 0; i < count; i++) {
            const heart = document.createElement("div");
            heart.className = "heart";
            heart.textContent = "❤";
            heart.style.left = Math.random() * 100 + "vw";
            heart.style.fontSize = (12 + Math.random() * 18) + "px";
            heart.style.animationDuration = (Math.random() * 8 + 8) + "s";
            heart.style.animationDelay = (Math.random() * 5) + "s";
            container.appendChild(heart);
        }
    }

    function initMobileMenu() {
        const menuBtn = document.getElementById("menuBtn");
        const menu = document.getElementById("menu");
        if (!menuBtn || !menu || menuBtn.dataset.gbBound === "true") return;
        menuBtn.dataset.gbBound = "true";

        menuBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            menu.classList.toggle("show");
        });

        menu.addEventListener("click", (e) => {
            if (e.target.closest("a")) {
                menu.classList.remove("show");
            }
        });

        document.addEventListener("click", (e) => {
            if (!menu.contains(e.target) && !menuBtn.contains(e.target)) {
                menu.classList.remove("show");
            }
        });
    }

    function updateNavbar() {
        const menu = document.getElementById("menu");
        if (!menu) return;
        const { isLoggedIn } = getAuthState();

        if (isLoggedIn) {
            menu.innerHTML =
                '<li><a href="index.html">Home</a></li>' +
                '<li><a href="allCampaigns.html?sort=MyCampaigns">My Campaigns</a></li>' +
                '<li><a href="dashboard(combined).html">Dashboard</a></li>' +
                '<li><a class="signup" href="dashboard(combined).html?target=profile">Profile</a></li>';
        } else {
            menu.innerHTML =
                '<li><a href="index.html">Home</a></li>' +
                '<li><a href="allCampaigns.html">Campaigns</a></li>' +
                '<li><a href="login.html">Login</a></li>' +
                '<li><a class="signup" href="signup.html">Sign Up</a></li>';
        }
    }

    function renderMaintenanceOverlay(message) {
        if (document.getElementById("gbMaintenanceOverlay")) return;
        const adminToken = localStorage.getItem("adminToken") || sessionStorage.getItem("adminToken");
        const isAdminRoute = /admin\.html/i.test(window.location.pathname || "");
        if (adminToken || isAdminRoute) return;

        const safeMsg = escapeHtml(
            message || "We are upgrading GiftBloom to make gifting even better. Please check back shortly!"
        );
        const overlay = document.createElement("div");
        overlay.id = "gbMaintenanceOverlay";
        overlay.style.cssText =
            "position:fixed;inset:0;z-index:99999;background:linear-gradient(135deg,#fff0f6,#ffffff);display:flex;align-items:center;justify-content:center;padding:24px;font-family:'Poppins',sans-serif;text-align:center;";
        overlay.innerHTML =
            '<div style="max-width:520px;background:#fff;padding:38px 28px;border-radius:24px;box-shadow:0 20px 50px rgba(255,77,141,0.18);border:1px solid #ffd1e3;">' +
            '<div style="font-size:52px;margin-bottom:10px;">🛠️</div>' +
            '<h1 style="color:#ff4d8d;font-size:30px;margin:0 0 12px;">Site Under Maintenance</h1>' +
            '<p style="color:#555;font-size:15px;line-height:1.6;margin:0 0 22px;">' + safeMsg + '</p>' +
            '<a href="admin.html" style="display:inline-block;padding:10px 20px;border-radius:999px;background:#fff0f6;color:#d6336c;text-decoration:none;font-weight:600;font-size:13px;">Admin Portal</a>' +
            '</div>';
        document.documentElement.appendChild(overlay);
    }

    async function loadSiteSettings() {
        const cacheKey = "gb_site_settings_v1";
        try {
            const cachedRaw = sessionStorage.getItem(cacheKey);
            if (cachedRaw) {
                const cached = JSON.parse(cachedRaw);
                if (cached && cached.expiresAt && Date.now() < cached.expiresAt && cached.data) {
                    if (cached.data.maintenanceMode) renderMaintenanceOverlay(cached.data.maintenanceMessage);
                    return cached.data;
                }
            }
        } catch (e) {}

        try {
            const res = await apiPost("getSiteSettings", {});
            if (res && res.status === "Success" && res.data) {
                try {
                    sessionStorage.setItem(
                        cacheKey,
                        JSON.stringify({ data: res.data, expiresAt: Date.now() + 20000 })
                    );
                } catch (e) {}
                if (res.data.maintenanceMode) {
                    renderMaintenanceOverlay(res.data.maintenanceMessage);
                }
                return res.data;
            }
        } catch (e) {
            // Non-fatal: do not block browsing on transient settings check error
        }
        return {
            maintenanceMode: false,
            allowSignup: true,
            allowDonation: true,
            maintenanceMessage: ""
        };
    }

    function showToast(message, type = "info", durationMs = 3500) {
        const toast = document.createElement("div");
        toast.className = "gb-toast gb-toast-" + type;
        const colors = {
            success: "#128a42",
            error: "#d63031",
            info: "#ff4d8d",
            warning: "#d97706"
        };
        toast.style.cssText =
            "position:fixed;bottom:24px;right:24px;z-index:99990;max-width:340px;padding:12px 18px;border-radius:14px;color:#fff;font-family:'Poppins',sans-serif;font-size:13.5px;font-weight:500;box-shadow:0 10px 28px rgba(0,0,0,0.2);opacity:0;transform:translateY(12px);transition:all 0.25s ease;background:" +
            (colors[type] || colors.info) + ";";
        toast.textContent = String(message || "");
        document.body.appendChild(toast);
        requestAnimationFrame(() => {
            toast.style.opacity = "1";
            toast.style.transform = "translateY(0)";
        });
        setTimeout(() => {
            toast.style.opacity = "0";
            toast.style.transform = "translateY(12px)";
            setTimeout(() => toast.remove(), 300);
        }, durationMs);
    }

    // Automatically verify maintenance status early on non-admin pages
    loadSiteSettings();

    global.GiftBloom = {
        API_URL,
        DEFAULT_GIFT_IMAGE,
        DEFAULT_QR_IMAGE,
        escapeHtml,
        escapeAttr,
        safeUrl,
        safeJsonParse,
        getDriveImageUrl,
        getAuthState,
        saveUserAuth,
        clearUserAuth,
        clearCampaignDraft,
        apiPost,
        parseDateValue,
        daysLeftUntil,
        initFloatingHearts,
        initMobileMenu,
        updateNavbar,
        loadSiteSettings,
        showToast
    };
})(window);
