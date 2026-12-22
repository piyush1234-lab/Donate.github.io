/*=====================================
      API & SHARED HELPERS
=====================================*/
const {
    API_URL,
    DEFAULT_GIFT_IMAGE,
    DEFAULT_QR_IMAGE,
    safeJsonParse,
    getDriveImageUrl,
    getAuthState,
    initFloatingHearts,
    loadSiteSettings,
    apiPost
} = window.GiftBloom;

const { isLoggedIn, user: currentUser, token: authToken } = getAuthState();

// Get Campaign ID from URL query parameters (e.g. donate.html?id=GBC123456)
const urlParams = new URLSearchParams(window.location.search);
const campaignId = urlParams.get('id');

if (!isLoggedIn || !currentUser || (!currentUser.userId && !currentUser.id)) {
    alert("You must be logged in to donate.");
    window.location.href = "login.html?redirect=" + encodeURIComponent("donate.html" + (campaignId ? ("?id=" + campaignId) : ""));
}

let activeCampaign = null;

/*=====================================
        FLOATING HEARTS & SETTINGS
=====================================*/
initFloatingHearts(18);

(async function checkDonationAvailability() {
    try {
        const settings = await loadSiteSettings();
        if (settings && settings.allowDonation === false) {
            const btn = document.getElementById("submitDonation");
            if (btn) {
                btn.disabled = true;
                btn.innerText = "⛔ Donations Paused";
            }
            const card = document.querySelector(".donate-card");
            if (card) {
                const notice = document.createElement("div");
                notice.style.cssText = "background:#fff0f6;border:1px solid #ff8fb8;color:#c2185b;padding:12px 14px;border-radius:12px;margin-bottom:14px;font-size:13.5px;font-weight:600;text-align:center;";
                notice.textContent = "⛔ Public donations are temporarily paused by the administrator.";
                card.prepend(notice);
            }
        }
    } catch (e) {}
})();

// Pre-fill donor info when logged in
if (currentUser) {
    const nameEl = document.getElementById("donorName");
    const emailEl = document.getElementById("donorEmail");
    if (nameEl && !nameEl.value) nameEl.value = currentUser.name || "";
    if (emailEl && !emailEl.value) emailEl.value = currentUser.email || "";
}

/*=====================================
        BACK BUTTON
=====================================*/
const backBtnEl = document.querySelector(".back-btn");
if (backBtnEl) {
    backBtnEl.onclick = () => {
        if (campaignId) {
            window.location.href = `campaigns.html?id=${campaignId}`;
        } else {
            history.back();
        }
    };
}

/*=====================================
        LOAD CAMPAIGN DETAILS
=====================================*/
async function loadDonateCampaign() {
    if (!campaignId) {
        alert("No campaign selected! Returning to home.");
        window.location.href = "index.html";
        return;
    }

    // 1. First check local storage cache for speed
    const allCampaigns = JSON.parse(localStorage.getItem("allCampaigns")) || JSON.parse(localStorage.getItem("myCampaigns")) || [];
    let found = allCampaigns.find(c => c.campaignId === campaignId || c.id === campaignId);

    if (found) {
        activeCampaign = found;
        renderCampaignDetails(found);
    }

    // 2. Fetch fresh data from Google Apps Script backend
    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                action: "getCampaignById",
                data: { campaignId: campaignId, token: currentUser?.token || "" }
            })
        });

        const result = await response.json();
        if (result.status === "Success" && result.data) {
            activeCampaign = result.data;
            renderCampaignDetails(result.data);
        } else if (!found) {
            alert("Campaign not found.");
            window.location.href = "index.html";
        }
    } catch (err) {
        console.warn("Backend fetch offline or slow, using cached data if available.", err);
    }
}

function renderCampaignDetails(data) {
    document.getElementById("campaignName").textContent = data.giftName || data.gift || "Special Gift";
    document.getElementById("campaignReceiver").textContent = "For " + (data.receiverName || data.receiver || "Someone Special") + " ❤️";
    document.getElementById("campaignCreator").textContent = "By " + (data.creatorName || data.creator || "Anonymous");

    // Display Campaign Image
    const campImgEl = document.getElementById("campaignImage");
    if (campImgEl) {
        campImgEl.src = getDriveImageUrl(data.image || data.giftImageUrl || data.giftImageBase64, 1000, DEFAULT_GIFT_IMAGE);
        campImgEl.onerror = () => { campImgEl.onerror = null; campImgEl.src = DEFAULT_GIFT_IMAGE; };
    }

    // Progress Bar
    const raised = Number(data.raisedAmount || data.raised) || 0;
    const goal = Number(data.targetAmount || data.target) || 1;
    const pct = Math.min(Math.round((raised / goal) * 100), 100);

    document.getElementById("raisedText").textContent = `₹${raised} Raised`;
    document.getElementById("goalText").textContent = `₹${goal} Goal`;

    document.getElementById("progressFill").style.width = pct + "%";

    // Payment Info (UPI & QR)
    if (data.upiId) {
        document.getElementById("upiId").value = data.upiId;
    }
    const qrImgEl = document.getElementById("qrImage");
    const qrSrc = data.qrImageUrl || data.qrImageBase64 || data.qrImage || "";
    if (qrImgEl && qrSrc) {
        qrImgEl.src = getDriveImageUrl(qrSrc, 800, DEFAULT_QR_IMAGE);
        qrImgEl.onerror = () => { qrImgEl.onerror = null; qrImgEl.src = DEFAULT_QR_IMAGE; };
    }

    // Show Message box ONLY if campaign allows it
    const msgSection = document.getElementById("messageSection");
    const allowMsg = data.receiveMessages === "Yes" || data.receiveMessages === "yes" ||
        String(data.receiveMessages).toUpperCase() === "TRUE" || data.receiveMessages === true;
    msgSection.style.display = allowMsg ? "block" : "none";

    // Disable donations if campaign is not Active
    const submitBtn = document.getElementById("submitDonation");
    if (submitBtn && data.status && data.status !== "Active") {
        submitBtn.disabled = true;
        submitBtn.innerText = data.status === "Completed" ? "🎉 Goal Reached" : "⛔ Campaign Unavailable";
    }
}


// Initial Call
loadDonateCampaign();

/*=====================================
        DONATION AMOUNT BUTTONS
=====================================*/
let selectedAmount = 0;
const amountBtns = document.querySelectorAll(".amount-btn");

amountBtns.forEach(btn => {
    btn.onclick = () => {
        amountBtns.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        selectedAmount = parseInt(btn.innerText.replace("₹", ""));
        document.getElementById("customAmount").value = "";
    };
});

document.getElementById("customAmount").addEventListener("input", (e) => {
    amountBtns.forEach(b => b.classList.remove("active"));
    selectedAmount = Number(e.target.value);
});

/*=====================================
        COPY UPI ID
=====================================*/
document.getElementById("copyUpi").onclick = () => {
    const upiInput = document.getElementById("upiId");
    navigator.clipboard.writeText(upiInput.value);

    const btn = document.getElementById("copyUpi");
    btn.innerHTML = "✅ Copied";
    setTimeout(() => {
        btn.innerHTML = "📋 Copy";
    }, 2000);
};

/*=====================================
        SUBMIT DONATION
=====================================*/
document.getElementById("submitDonation").onclick = async () => {
    const name = document.getElementById("donorName").value.trim();
    const email = document.getElementById("donorEmail").value.trim();
    const message = document.getElementById("donorMessage").value.trim();
    const anonymous = document.getElementById("anonymous").checked;
    const paid = document.getElementById("paymentDone").checked;

    if (selectedAmount <= 0) {
        alert("Please select or enter a valid donation amount.");
        return;
    }
    if (!name) {
        alert("Please enter your name.");
        return;
    }
    if (!email) {
        alert("Please enter your email.");
        return;
    }
    if (!paid) {
        alert("Please confirm that you have completed the payment.");
        return;
    }

    const submitBtn = document.getElementById("submitDonation");
    const originalBtnText = submitBtn.innerText;
    submitBtn.innerText = "⏳ Recording Donation...";
    submitBtn.disabled = true;

    const donationData = {
        campaignId: campaignId,
        donorName: anonymous ? "Anonymous" : name,
        donorEmail: email,
        amount: selectedAmount,
        message: message,
        anonymous: anonymous,
        token: authToken || currentUser?.token || ""
    };

    try {
        const result = await apiPost("recordDonation", donationData);
        if (!result || result.status !== "Success") {
            throw new Error((result && result.message) || "Failed to record donation.");
        }

        const serverDonationId = (result.data && result.data.donationId) || ("GBD" + Date.now().toString().slice(-8));
        const donations = safeJsonParse(localStorage.getItem("donations"), []) || [];
        donations.push({
            id: serverDonationId,
            donationId: serverDonationId,
            campaignId: campaignId,
            donorName: donationData.donorName,
            donorEmail: email,
            amount: selectedAmount,
            message: message,
            anonymous: anonymous,
            status: "Pending",
            date: new Date().toLocaleDateString()
        });
        localStorage.setItem("donations", JSON.stringify(donations));

        // Update UI State to Success ONLY AFTER server confirms
        document.querySelector(".payment-box").style.display = "none";
        submitBtn.style.display = "none";
        document.querySelector(".payment-check").style.display = "none";

        document.getElementById("successCard").classList.remove("hidden");
        document.getElementById("donationId").innerText = serverDonationId;
    } catch (err) {
        alert("❌ " + (err.message || "Could not submit donation. Please check your connection and try again."));
        submitBtn.innerText = originalBtnText;
        submitBtn.disabled = false;
    }
};

/*=====================================
        NAVIGATION BUTTONS
=====================================*/
document.getElementById("backCampaign").onclick = () => {
    window.location.href = `campaigns.html?id=${encodeURIComponent(campaignId || "")}`;
};

document.getElementById("goDashboard").onclick = () => {
    window.location.href = "dashboard(combined).html";
};
