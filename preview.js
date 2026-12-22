/*=====================================
        API & SHARED HELPERS
=====================================*/
const {
    API_URL,
    escapeHtml,
    safeJsonParse,
    getDriveImageUrl,
    getAuthState,
    initMobileMenu,
    initFloatingHearts,
    DEFAULT_GIFT_IMAGE,
    DEFAULT_QR_IMAGE
} = window.GiftBloom;

const { isLoggedIn, user: currentUser, token: authToken } = getAuthState();

if (!isLoggedIn || !currentUser || (!currentUser.userId && !currentUser.id)) {
    alert("You must be logged in to view this page.");
    window.location.href = "login.html?redirect=" + encodeURIComponent("preview.html");
}

const activeUserId = (currentUser && (currentUser.userId || currentUser.id)) || "";
const DRAFT_KEY = "draftData_" + activeUserId;
const EXPENSES_KEY = "campaignExpenses_" + activeUserId;
const DRAFT_TIME_KEY = "draftTime_" + activeUserId;
const EXPENSE_TIME_KEY = "expenseTime_" + activeUserId;

initMobileMenu();
initFloatingHearts(18);

/*=====================================
      LOAD CAMPAIGN & ENFORCE CHAIN
=====================================*/
const campaign = safeJsonParse(localStorage.getItem(DRAFT_KEY), null);
const expenses = safeJsonParse(localStorage.getItem(EXPENSES_KEY), []) || [];

if (!campaign || expenses.length === 0) {
    alert("Access Denied ❌ Please complete campaign details and expenses first.");
    window.location.href = "create.html?new=true";
}

// Populate UI
if (campaign) {
    document.getElementById("giftName").innerText = campaign.gift || "Unknown Gift";
    document.getElementById("receiver").innerText = campaign.receiver || "Unknown";
    document.getElementById("creator").innerText = campaign.creator || "Unknown";
    document.getElementById("occasion").innerText = campaign.occasion || "Not specified";
    document.getElementById("category").innerText = campaign.category || "Not specified";
    document.getElementById("target").innerText = campaign.target || campaign.targetAmount || "0";
    document.getElementById("targetAmount").innerText = campaign.target || campaign.targetAmount || "0";
    document.getElementById("date").innerText = campaign.targetDate || "--";
    document.getElementById("story").innerText = campaign.story || "No story provided.";
}

// Load Images (supports Base64 or Google Drive URL in Edit Mode)
const giftPreview = document.getElementById("giftPreview");
const giftSrc = campaign ? (campaign.giftImageBase64 || campaign.giftImageUrl || "") : "";
if (giftPreview && giftSrc) {
    giftPreview.src = getDriveImageUrl(giftSrc, 1000, DEFAULT_GIFT_IMAGE);
} else if (giftPreview) {
    giftPreview.style.display = "none";
}

const qrPreview = document.getElementById("qrPreview");
const qrDeletedText = document.getElementById("qrDeletedText");
const upiIdPreview = document.getElementById("upiIdPreview");

const qrSrc = campaign ? (campaign.qrImageBase64 || campaign.qrImageUrl || "") : "";
if (qrPreview && qrSrc) {
    qrPreview.src = getDriveImageUrl(qrSrc, 800, DEFAULT_QR_IMAGE);
} else if (qrPreview) {
    qrPreview.style.display = "none";
    if (campaign && campaign.upiId && qrDeletedText) qrDeletedText.style.display = "block";
}

if (upiIdPreview && campaign) {
    upiIdPreview.value = campaign.upiId ? campaign.upiId : "No UPI ID found";
}

/*=====================================
      QR & UPI VERIFICATION LOGIC
=====================================*/
const upiCorrectRadios = document.getElementsByName("upiCorrect");
const manualUpdateBox = document.getElementById("manualUpdateBox");
const manualUpdateRadios = document.getElementsByName("manualUpdate");
const newUpiBox = document.getElementById("newUpiBox");
const newUpiInput = document.getElementById("newUpiInput");
const upiTick = document.getElementById("upiTick");
const updateUpiBtn = document.getElementById("updateUpiBtn");

upiCorrectRadios.forEach(radio => {
    radio.addEventListener("change", (e) => {
        if (e.target.value === "no") {
            manualUpdateBox.style.display = "block";
            manualUpdateRadios.forEach(r => r.checked = false);
            newUpiBox.style.display = "none";
            newUpiInput.value = "";
            upiTick.style.display = "none";
            updateUpiBtn.style.display = "none";
        } else {
            manualUpdateBox.style.display = "none";
        }
    });
});

manualUpdateRadios.forEach(radio => {
    radio.addEventListener("change", (e) => {
        if (e.target.value === "no") {
            alert("Please recreate the campaign from the beginning.");
            window.location.href = "create.html";
        } else if (e.target.value === "yes") {
            newUpiBox.style.display = "block";
        }
    });
});

// SCAN UPLOADED FILE & STRICTLY MATCH TYPED ID
let newlyScannedUpi = "";
let newQrBase64 = "";
const newQrUpload = document.getElementById("newQrUpload");
const qrScanStatus = document.getElementById("qrScanStatus");
const upiMatchError = document.getElementById("upiMatchError");

if (newQrUpload) {
    newQrUpload.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;

        qrScanStatus.style.display = "block";
        qrScanStatus.innerText = "Scanning QR... ⏳";
        qrScanStatus.style.color = "#ffb300";

        const reader = new FileReader();
        reader.onload = function(event) {
            newQrBase64 = event.target.result; 
            
            const img = new Image();
            img.onload = function() {
                const canvas = document.createElement("canvas");
                const context = canvas.getContext("2d", { willReadFrequently: true });
                canvas.width = img.width;
                canvas.height = img.height;
                context.drawImage(img, 0, 0, img.width, img.height);
                const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
                
                // Read QR Code
                const code = jsQR(imageData.data, imageData.width, imageData.height);

                if (code && code.data.toLowerCase().includes("upi://pay")) {
                    let upiId = "Unknown UPI ID";
                    try {
                        const params = new URLSearchParams(code.data.substring(code.data.indexOf('?')));
                        if (params.has('pa')) upiId = params.get('pa');
                    } catch (err) {}
                    
                    newlyScannedUpi = upiId;
                    qrScanStatus.innerText = "✅ QR Scanned Successfully!";
                    qrScanStatus.style.color = "#2e7d32";
                    checkMatch(); 
                } else {
                    newlyScannedUpi = "";
                    qrScanStatus.innerText = "❌ Could not detect valid UPI QR.";
                    qrScanStatus.style.color = "#ff4d4d";
                    checkMatch();
                }
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function checkMatch() {
    const val = newUpiInput.value.trim();
    if (val === "" || newlyScannedUpi === "") {
        upiTick.style.display = "none";
        updateUpiBtn.style.display = "none";
        if (upiMatchError) upiMatchError.style.display = "none";
        return;
    }
    if (val === newlyScannedUpi) {
        upiTick.style.display = "inline";
        updateUpiBtn.style.display = "block";
        if (upiMatchError) upiMatchError.style.display = "none";
    } else {
        upiTick.style.display = "none";
        updateUpiBtn.style.display = "none";
        if (upiMatchError) upiMatchError.style.display = "block";
    }
}

if (newUpiInput) newUpiInput.addEventListener("input", checkMatch);

if (updateUpiBtn) {
    updateUpiBtn.addEventListener("click", () => {
        alert("The QR image and UPI ID have been successfully updated.");
        const newUpi = newUpiInput.value.trim();
        
        campaign.upiId = newUpi;
        if (newQrBase64) campaign.qrImageBase64 = newQrBase64;
        
        localStorage.setItem(DRAFT_KEY, JSON.stringify(campaign));
        
        if (newQrBase64) {
            qrPreview.src = newQrBase64;
            qrPreview.style.display = "block";
            if (qrDeletedText) qrDeletedText.style.display = "none";
        }
        
        upiIdPreview.value = newUpi;
        document.querySelector('input[name="upiCorrect"][value="yes"]').checked = true;
        manualUpdateBox.style.display = "none";
    });
}

/*=====================================
      LOAD EXPENSES
=====================================*/
const table = document.getElementById("expenseTable");
let total = 0;

expenses.forEach(exp => {
    const row = document.createElement("div");
    row.className = "expense-item";
    row.innerHTML = `<span>${escapeHtml(exp.item)}</span><strong>₹${Number(exp.amount) || 0}</strong>`;
    table.appendChild(row);
    total += Number(exp.amount) || 0;
});

document.getElementById("expenseTotal").innerText = total;

const target = Number(campaign.target || 0);
document.getElementById("remaining").innerText = (target - total);

/*=====================================
      PROGRESS
=====================================*/
let percent = target > 0 ? (total / target) * 100 : 0;
document.getElementById("progressFill").style.width = Math.min(percent, 100) + "%";

/*=====================================
      BACK & EDIT BUTTONS
=====================================*/
const backBtn = document.querySelector(".back-btn");
if (backBtn) backBtn.onclick = () => { history.back(); };
const editBtn = document.getElementById("editBtn");
if (editBtn) editBtn.onclick = () => { window.location = "create.html"; };

/*=====================================
      PUBLISH (TO GOOGLE SHEETS)
=====================================*/
document.getElementById("publishBtn").addEventListener("click", async () => {

    const agree1 = document.getElementById("agree1");
    const agree2 = document.getElementById("agree2");

    if (!agree1.checked || !agree2.checked) {
        alert("Please accept both agreements to proceed.");
        return;
    }

    const isEdit = Boolean(
        (campaign && campaign.isEdit) ||
        localStorage.getItem("editingIndex") ||
        localStorage.getItem("editCampaignId")
    );

    const publishBtn = document.getElementById("publishBtn");
    publishBtn.innerHTML = isEdit ? "Updating Campaign... 🚀" : "Publishing to Cloud... 🚀";
    publishBtn.disabled = true;

    // Generate ID if missing
    if (!campaign.campaignId) {
        campaign.campaignId = "GBC-" + Date.now().toString().slice(-6);
    }

    const giftPayload = (campaign.giftImageBase64 && String(campaign.giftImageBase64).startsWith("data:image"))
        ? campaign.giftImageBase64
        : "";
    const qrPayload = (campaign.qrImageBase64 && String(campaign.qrImageBase64).startsWith("data:image"))
        ? campaign.qrImageBase64
        : "";

    // 🔥 STRICT PAYLOAD CONSTRUCTION
    const payloadData = {
        campaignId: campaign.campaignId,
        ownerId: activeUserId,
        token: authToken || currentUser?.token || "",
        gift: campaign.gift || "",
        receiver: campaign.receiver || "",
        creator: campaign.creator || "",
        occasion: campaign.occasion || "",
        category: campaign.category || "",
        targetAmount: Number(campaign.target || campaign.targetAmount) || 0,
        targetDate: campaign.targetDate || "",
        story: campaign.story || "",
        receiveMessages: campaign.receiveMessages === "no" || campaign.receiveMessages === false ? false : true,
        giftImageBase64: giftPayload,
        qrImageBase64: qrPayload,
        upiId: campaign.upiId || "",
        expenses: JSON.stringify(expenses)
    };

    try {
        // 1. SEND TO GOOGLE SHEETS BACKEND
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: isEdit ? "updateCampaign" : "createCampaign", data: payloadData })
        });

        const result = await response.json();

        if (result.status === "Success") {
            const finalCampaignId = (result.data && result.data.campaignId) || campaign.campaignId;
            payloadData.campaignId = finalCampaignId;
            payloadData.giftImageBase64 = campaign.giftImageBase64 || campaign.giftImageUrl || "";
            payloadData.qrImageBase64 = campaign.qrImageBase64 || campaign.qrImageUrl || "";

            // 2. SAVE LOCALLY FOR DASHBOARD/SUCCESS CACHE
            let allCampaigns = safeJsonParse(localStorage.getItem("myCampaigns"), []) || [];
            const existIdx = allCampaigns.findIndex(c => c.campaignId === finalCampaignId);
            if (existIdx !== -1) {
                allCampaigns[existIdx] = { ...allCampaigns[existIdx], ...payloadData };
            } else {
                allCampaigns.push(payloadData);
            }
            localStorage.setItem("myCampaigns", JSON.stringify(allCampaigns));
            localStorage.setItem("lastPublishedCampaignId", finalCampaignId);

            // 3. CLEAN UP ALL USER DRAFTS
            localStorage.removeItem(DRAFT_KEY);
            localStorage.removeItem(EXPENSES_KEY);
            localStorage.removeItem(DRAFT_TIME_KEY);
            localStorage.removeItem(EXPENSE_TIME_KEY);
            localStorage.removeItem("editingIndex");
            localStorage.removeItem("editCampaignId");

            // 4. TRANSITION TO SUCCESS OR BACK TO CAMPAIGN
            alert(isEdit ? "Campaign Updated Successfully ❤️" : "Campaign Published Successfully ❤️");
            window.location.href = isEdit
                ? ("campaigns.html?id=" + encodeURIComponent(finalCampaignId))
                : ("success.html?id=" + encodeURIComponent(finalCampaignId));
        } else {
            throw new Error(result.message || "Unknown server error");
        }

    } catch (error) {
        alert("❌ Error publishing to database: " + error.message);
        publishBtn.innerHTML = "🚀 Publish Campaign";
        publishBtn.disabled = false;
    }
});
