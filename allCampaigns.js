/*=====================================
    GIFTBLOOM API & SHARED HELPERS
=====================================*/
const {
    API_URL,
    DEFAULT_GIFT_IMAGE,
    escapeHtml,
    escapeAttr,
    getDriveImageUrl,
    getAuthState,
    updateNavbar,
    initMobileMenu
} = window.GiftBloom;

const { isLoggedIn, user: currentUser } = getAuthState();

let currentTab = "Active"; // Live or Completed
let globalCampaignsData = [];

/*=====================================
    INITIALIZE DROPDOWN & URL CHECK
=====================================*/
const sortDropdown = document.getElementById("campaignSort");

if (sortDropdown) {
    sortDropdown.innerHTML = `
        <option value="Trending">🔥 Trending (Highest Raised)</option>
        <option value="All">📅 All Campaigns (Newest)</option>
        <option value="MyCampaigns">👤 My Campaigns</option>
    `;

    const urlParams = new URLSearchParams(window.location.search);
    const directSort = urlParams.get("sort");
    const directTab = urlParams.get("tab");
    if (directTab === "Completed") currentTab = "Completed";

    if (directSort === "MyCampaigns") {
        if (!isLoggedIn || !currentUser) {
            alert("Please login to view your campaigns.");
            window.location.href = "login.html";
        } else {
            sortDropdown.value = "MyCampaigns";
        }
    } else if (directSort === "Trending" || directSort === "All") {
        sortDropdown.value = directSort;
    } else {
        sortDropdown.value = "Trending";
    }

    sortDropdown.addEventListener("change", renderCampaigns);
}

/*=====================================
    FETCH CAMPAIGNS FROM CLOUD
=====================================*/
async function loadAllCampaignsFromCloud() {
    const container = document.getElementById("campaignList");
    if (!container) return;

    // Show Loading UI
    container.innerHTML = `
        <div style="text-align:center; width:100%; padding:40px; color:#666;">
            <h2>Loading Campaigns... ⏳</h2>
            <p>Fetching the latest gifts from the cloud.</p>
        </div>
    `;

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                action: "getAllCampaigns"
            })
        });

        const result = await response.json();

        if (result.status === "Success") {
            // Standardize the data fields so they match your frontend design
            globalCampaignsData = result.data.map(c => ({
                ...c,
                target: c.targetAmount || c.target || c.goal,
                raised: c.raisedAmount || c.raised || 0,
                image: c.giftImageUrl || c.giftImage || c.image,
                gift: c.giftName || c.gift,
                status: c.status || "Active"
            }));

            // Auto-update Completed status based on targets
            globalCampaignsData.forEach(c => {
                if (c.status === "Active" && Number(c.target) > 0 && Number(c.raised) >= Number(c.target)) {
                    c.status = "Completed";
                }
            });

            renderCampaigns();
        } else {
            container.innerHTML = `<p style="text-align:center; width:100%; color:#d60000;">❌ ${escapeHtml(result.message || "Failed to load campaigns.")}</p>`;
        }
    } catch (error) {
        console.error("Fetch error:", error);
        container.innerHTML = `<p style="text-align:center; width:100%; color:#d60000;">❌ Network Error. Please check your connection.</p>`;
    }
}

/*=====================================
    CHANGE TAB HELPER
=====================================*/
function changeTab(status) {
    currentTab = status === "Completed" ? "Completed" : "Active";
    renderCampaigns();
}

/*=====================================
    RENDER CAMPAIGNS (CORE LOGIC)
=====================================*/
function renderCampaigns() {
    document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.remove("active"));
    const activeTabBtn = document.getElementById(`tab-${currentTab}`);
    if (activeTabBtn) activeTabBtn.classList.add("active");

    const container = document.getElementById("campaignList");
    if (!container) return;
    container.innerHTML = "";

    // Filter by Tab AND remove "Hidden" campaigns from public view
    let tabFiltered = globalCampaignsData.filter(c => c.status === currentTab && c.status !== "Hidden");

    // Calculate Trending (Top 3 highest raised in the current tab)
    const trendingCampaignIds = [...tabFiltered]
        .sort((a, b) => Number(b.raised) - Number(a.raised))
        .slice(0, 3)
        .map(c => c.campaignId);

    let filtered = [...tabFiltered];
    const sortType = sortDropdown ? sortDropdown.value : "Trending";

    // Handle "My Campaigns" Auth Check
    if (sortType === "MyCampaigns" && (!isLoggedIn || !currentUser)) {
        alert("Please login to view your campaigns.");
        if (sortDropdown) sortDropdown.value = "Trending"; 
        window.location.href = "login.html";
        return; 
    }

    if (sortType === "MyCampaigns" && isLoggedIn && currentUser) {
        filtered = filtered.filter(c =>
            c.ownerId === currentUser.userId ||
            c.ownerId === currentUser.email ||
            c.ownerId === currentUser.id
        );
    } 

    // Apply Sorting
    if (sortType === "Trending") {
        filtered.sort((a, b) => Number(b.raised) - Number(a.raised));
    } else if (sortType === "All") {
        // Reverse to show newest first (assuming array is chronologically appended)
        filtered.reverse(); 
    }

    // Empty State
    if (filtered.length === 0) {
        container.innerHTML = `<p style="text-align:center; width:100%; color:#888; margin-top:40px; font-size:18px;">No campaigns found in this view ❤️</p>`;
        return;
    }

    // Render Cards
    filtered.forEach((c) => {
        let trendingBadge = "";
        if (trendingCampaignIds.includes(c.campaignId) && Number(c.raised) > 0) {
            const badgeColors = "background:#fff0f3; color:#ff2b4a; border:1px solid #ff2b4a;";
            trendingBadge = `<span class="badge" style="${badgeColors}">🔥 Trending</span>`;
        }

        let adminBadge = "";
        if (c.adminStatus === "Approved" || c.verified === true || c.verified === "true") {
            adminBadge = `<span class="badge" style="background:#e3fcef; color:#0b8a38; border:1px solid #0b8a38; margin-left:8px;">✅ Verified</span>`;
        }

        const displayImage = getDriveImageUrl(c.image || c.giftImageUrl, 1000, DEFAULT_GIFT_IMAGE);
        const safeId = escapeHtml(c.campaignId || "ID");
        const safeGift = escapeHtml(c.gift || "Gift Campaign");
        const safeReceiver = escapeHtml(c.receiver || "Someone Special");
        const href = "campaigns.html?id=" + encodeURIComponent(c.campaignId || "");

        container.innerHTML += `
        <div class="card">
            <img src="${escapeAttr(displayImage)}" alt="${escapeAttr(c.gift || "Campaign Image")}" onerror="this.onerror=null; this.src='${escapeAttr(DEFAULT_GIFT_IMAGE)}';">
            
            <div style="margin:10px 0; display:flex; justify-content:space-between; align-items:center;">
                <div>
                    <span class="badge">🆔 ${safeId}</span>
                    ${adminBadge}
                </div>
                ${trendingBadge}
            </div>
            
            <h3>${safeGift}</h3>
            <p>For: ${safeReceiver}</p>
            <p style="font-size:13px; color:#666; margin-top:5px;">💰 Raised: ₹${Number(c.raised) || 0} / ₹${Number(c.target) || 0}</p>
            
            <button class="view-campaign-btn" data-href="${escapeAttr(href)}" style="width:100%; padding:10px; border:none; border-radius:10px; background:#ff4d8d; color:white; margin-top:10px; cursor:pointer; font-weight:bold;">
                View Campaign →
            </button>
        </div>`;
    });

    container.querySelectorAll(".view-campaign-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            window.location.href = btn.dataset.href || "allCampaigns.html";
        });
    });
}

/*=====================================
        DYNAMIC AUTH MENU & MOBILE NAV
=====================================*/
updateNavbar();
initMobileMenu();

// 🔥 KICK OFF THE FETCH ON PAGE LOAD
loadAllCampaignsFromCloud();
