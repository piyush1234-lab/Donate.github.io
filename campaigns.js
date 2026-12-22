const {
    API_URL,
    DEFAULT_GIFT_IMAGE,
    escapeHtml,
    escapeAttr,
    safeJsonParse,
    getDriveImageUrl,
    getAuthState,
    updateNavbar,
    initMobileMenu,
    initFloatingHearts,
    daysLeftUntil,
    apiPost
} = window.GiftBloom;

const { isLoggedIn, user: currentUser, token: authToken } = getAuthState();

/* =================================================================
   SECTION 1 & 2: DYNAMIC NAVIGATION MENU & MOBILE MENU
================================================================= */
updateNavbar();
initMobileMenu();

/* =================================================================
   SECTION 3: GET THE CAMPAIGN DATA USING THE URL & BACKEND
================================================================= */
let urlParams = new URLSearchParams(window.location.search);
let campaignId = urlParams.get('id');

let isUserLoggedIn = isLoggedIn ? "true" : "false";
let currentCampaign = null;


async function loadCampaignData() {
    if (!campaignId) {
        alert("Campaign not found!");
        window.location.href = "dashboard(combined).html";
        return;
    }

    try {
        // Fetch live data from Google Sheets (loader.js intercepts this automatically)
        let response = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ 
                action: "getCampaignById", 
                data: { campaignId: campaignId, token: currentUser?.token || "" } 
            })
        });

        let result = await response.json();

        // If successful, set currentCampaign and render the page
        if (result.status === "Success") {
            currentCampaign = result.data;
            
            // SEPARATED TRY-CATCH: Isolates rendering crashes from database crashes
            try {
                renderCampaignPage();
            } catch (renderError) {
                console.error("Rendering Error:", renderError);
                alert("Campaign loaded, but there was an error displaying the details on the page.");
            }

        } else {
            alert("Error: " + result.message);
            window.location.href = "dashboard(combined).html";
        }
    } catch (networkError) {
        console.error("Failed to fetch from DB:", networkError);
        alert("Could not connect to the database. Please check your internet connection.");
    }
}

/* =================================================================
   SECTION 4: RENDER PAGE LOGIC 
================================================================= */
function renderCampaignPage() {
    if (currentCampaign === undefined || currentCampaign === null) {
        alert("Campaign not found!");
        window.location.href = "dashboard(combined).html"; 
        return; 
    } 

    // ADMIN FIX 1: HIDDEN CAMPAIGN SECURITY CHECK
    let isOwnerCheck = false;
    if (isUserLoggedIn === "true" && currentUser !== null) {
        if (currentCampaign.ownerId === currentUser.email || currentCampaign.ownerId === currentUser.userId || currentCampaign.ownerId === currentUser.id) {
            isOwnerCheck = true;
        }
    }
    
    if (currentCampaign.status === "Hidden" && !isOwnerCheck) {
        alert("This campaign is currently hidden by the Administrator.");
        window.location.href = "allCampaigns.html";
        return; 
    }

    document.getElementById("mainContent").style.display = "block";

    // Track a unique view per browser session (skip if the owner is viewing their own campaign)
    const viewedKey = "viewed_" + campaignId;
    const isOwnerViewing = currentUser && (currentCampaign.ownerId === currentUser.userId || currentCampaign.ownerId === currentUser.id);
    if (!sessionStorage.getItem(viewedKey) && !isOwnerViewing) {
        sessionStorage.setItem(viewedKey, "true");
        fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: "incrementCampaignView", data: { campaignId: campaignId } })
        }).catch(() => {});
    }  
        
    // ADMIN FIX 2: ADD "VERIFIED" BADGE NEXT TO TITLE
    let titleText = currentCampaign.gift || currentCampaign.giftName || "Gift Campaign";

    let isVerified = Boolean(currentCampaign.verified) && 
                     String(currentCampaign.verified).toLowerCase() !== "false" && 
                     String(currentCampaign.verified).trim() !== "";

    if (currentCampaign.adminStatus === "Approved") {
        isVerified = true;
    }

    document.getElementById("giftName").innerHTML = `
        <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 10px;">
            <span>${escapeHtml(titleText)}</span>
            ${isVerified ? `<span style="display:inline-flex;align-items:center;gap:4px;background:#e8f5e9;color:#2e7d32;font-size:12px;font-weight:600;padding:4px 10px;border-radius:20px;margin-left:8px;">✅ Admin Verified</span>` : ""}
        </div>
    `;

    document.getElementById("campaignStory").innerText = currentCampaign.story || "No story provided.";
    document.querySelector(".receiver").innerText = "For " + (currentCampaign.receiver || "Someone special") + " ❤️";
    document.querySelector(".creator").innerText = "👤 By " + (currentCampaign.creator || "Anonymous");
    
    const giftImgEl = document.getElementById("giftImage");
    if (giftImgEl) {
        giftImgEl.src = getDriveImageUrl(currentCampaign.giftImageUrl || currentCampaign.image, 1000, DEFAULT_GIFT_IMAGE);
        giftImgEl.onerror = function() { giftImgEl.onerror = null; giftImgEl.src = DEFAULT_GIFT_IMAGE; };
    }

    let infoBoxes = document.querySelectorAll(".detail-box p");
    if (infoBoxes.length >= 4) {
        infoBoxes[0].innerText = currentCampaign.gift || "Unknown";
        infoBoxes[1].innerText = currentCampaign.occasion || "Special Occasion";
        infoBoxes[2].innerText = currentCampaign.category || "General";
        
        let formattedDate = "TBD";
        if (currentCampaign.targetDate) {
            let d = new Date(currentCampaign.targetDate);
            if (!isNaN(d)) {
                formattedDate = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
            }
        }
        infoBoxes[3].innerText = formattedDate;
    }

    /* --- MATH FOR PROGRESS BAR & STATS --- */
    let raisedAmount = Number(currentCampaign.raisedAmount ?? currentCampaign.raised) || 0;
    let targetAmount = Number(currentCampaign.targetAmount ?? currentCampaign.target) || 0;
    
    let percentage = targetAmount > 0 ? (raisedAmount / targetAmount) * 100 : 0;
    if (percentage > 100) percentage = 100; 

    let fillBar = document.querySelector(".fill");
    if (fillBar !== null) {
        fillBar.style.width = "0%"; 
        setTimeout(function() { fillBar.style.width = percentage + "%"; }, 300);
    }
    
    let progressInfo = document.querySelector(".progress-info");
    if (progressInfo) {
        progressInfo.innerHTML = `
            <span>${Math.round(percentage)}% Funded</span>
            <span>₹${raisedAmount} / ₹${targetAmount}</span>
        `;
    }

    let remainingAmount = targetAmount - raisedAmount;
    if (remainingAmount < 0) remainingAmount = 0; 
    
    let donorsCount = currentCampaign.donorsCount || 0;

    let daysLeft = "--";
    let isCampaignEnded = (currentCampaign.status === "Completed");

    if (currentCampaign.targetDate) {
        const diffDays = daysLeftUntil(currentCampaign.targetDate);
        if (diffDays !== null) {
            if (diffDays < 0) {
                daysLeft = "Ended";
                isCampaignEnded = true;
            } else {
                daysLeft = diffDays;
            }
        }
    }

    let heroStats = document.querySelector(".hero-stats");
    if (heroStats) {
        heroStats.innerHTML = `
            <div><h3>${donorsCount}</h3><p>Donors</p></div>
            <div><h3>${daysLeft}</h3><p>Days Left</p></div>
            <div><h3>₹${remainingAmount}</h3><p>Remaining</p></div>
        `;
    }


    /* --- 🛡️ HELPER: SAFELY PARSE ARRAYS FROM GOOGLE SHEETS --- */
    function getSafeArray(data) {
        if (Array.isArray(data)) return data;
        if (typeof data === 'string' && data.trim() !== '') {
            try {
                let parsed = JSON.parse(data);
                return Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                return [];
            }
        }
        return [];
    }

    /* --- DYNAMIC DONATIONS --- */
    let donationsList = getSafeArray(currentCampaign.donations);
    let donationSection = document.querySelector(".donations .glass");
    
    if (donationSection) {
        let donationsHTML = "<h2>❤️ Recent Donations</h2>";
        if (donationsList.length === 0) {
            donationsHTML += "<p style='color:#666;'>No verified donations yet. Be the first!</p>";
        } else {
            donationsList.forEach(d => {
                donationsHTML += `
                <div class="donation-item">
                    <span>${escapeHtml(d.name || "Supporter")}</span>
                    <strong>₹${Number(d.amount) || 0}</strong>
                </div>`;
            });
        }
        donationSection.innerHTML = donationsHTML;
    }

    /* --- DYNAMIC EXPENSES --- */
    let expensesList = getSafeArray(currentCampaign.expenses);
    let expenseSection = document.querySelector(".expenses .glass");
    
    if (expenseSection) {
        let expensesHTML = "<h2>💸 Expense Tracker</h2>";
        let totalExp = 0;
        
        if (expensesList.length === 0) {
            expensesHTML += "<p style='color:#666;'>No expenses recorded yet.</p>";
        } else {
            expensesList.forEach(e => {
                const cost = Number(e.amount) || 0;
                expensesHTML += `
                <div class="expense-item">
                    <span>${escapeHtml(e.item || "Item")}</span>
                    <strong>₹${cost}</strong>
                </div>`;
                totalExp += cost;
            });
            expensesHTML += `
            <hr>
            <div class="expense-item total">
                <span>Total Expense</span>
                <strong>₹${totalExp}</strong>
            </div>`;
        }
        expenseSection.innerHTML = expensesHTML;
    }

    /* --- DYNAMIC WISHES --- */
    let wishesList = getSafeArray(currentCampaign.wishes);
    if (wishesList.length === 0 && donationsList.length > 0) {
        wishesList = donationsList.filter(d => d.message && String(d.message).trim() !== "");
    }
    let wishesSection = document.querySelector(".wishes .glass");
    
    if (wishesSection) {
        let wishesHTML = "<h2>💬 Wishes & Messages</h2>";
        if (wishesList.length === 0) {
            wishesHTML += "<p style='color:#666;'>No messages yet.</p>";
        } else {
            wishesList.forEach(w => {
                wishesHTML += `
                <div class="wish-item">
                    <h4>${escapeHtml(w.name || "Anonymous")} ❤️</h4>
                    <p>${escapeHtml(w.message || "")}</p>
                </div>`;
            });
        }
        wishesSection.innerHTML = wishesHTML;
    }

    /* =================================================================
       SECTION 5: SHOW THE RIGHT BUTTONS (GUEST VS SUPPORTER VS OWNER)
    ================================================================= */
    let heroButtonsArea = document.getElementById("heroActions");
    let isOwner = false;

    if (isUserLoggedIn === "true" && currentUser !== null) {
        if (currentCampaign.ownerId === currentUser.email || currentCampaign.ownerId === currentUser.userId || currentCampaign.ownerId === currentUser.id) {
            isOwner = true;
        }
    }

    if (isOwner === true) {
        if (heroButtonsArea) {
            heroButtonsArea.className = "owner-action-grid"; 
            heroButtonsArea.innerHTML = `
                <button class="owner-action-btn" id="editBtn">✏ Edit</button>
                <button class="owner-action-btn" id="analyticsBtn">📊 Analytics</button>
                <button class="owner-action-btn" id="extendBtn">📅 Extend</button>
                <button class="owner-action-btn" id="deleteBtn">🗑 Delete</button>
            `;
            
            document.getElementById("editBtn").onclick = function() {
                const uid = String((currentUser && (currentUser.userId || currentUser.id)) || "").trim();
                const cid = currentCampaign.campaignId || campaignId;
                const draftPayload = {
                    campaignId: cid,
                    ownerId: currentCampaign.ownerId || uid,
                    isEdit: true,
                    creator: currentCampaign.creator || "",
                    gift: currentCampaign.gift || currentCampaign.giftName || "",
                    receiver: currentCampaign.receiver || "",
                    occasion: currentCampaign.occasion || "Birthday",
                    category: currentCampaign.category || "Soft Toy",
                    target: currentCampaign.targetAmount || currentCampaign.target || 0,
                    targetDate: currentCampaign.targetDate || "",
                    story: currentCampaign.story || "",
                    receiveMessages: (currentCampaign.receiveMessages === false || String(currentCampaign.receiveMessages).toLowerCase() === "no" || String(currentCampaign.receiveMessages).toUpperCase() === "FALSE") ? "no" : "yes",
                    giftImageBase64: currentCampaign.giftImageUrl || "",
                    qrImageBase64: currentCampaign.qrImageUrl || "",
                    upiId: currentCampaign.upiId || "",
                    status: currentCampaign.status || "Active",
                    adminApproved: currentCampaign.adminStatus || "Pending"
                };
                localStorage.setItem("draftData_" + uid, JSON.stringify(draftPayload));
                localStorage.setItem("draftTime_" + uid, String(Date.now()));
                localStorage.setItem("campaignExpenses_" + uid, JSON.stringify(getSafeArray(currentCampaign.expenses)));
                localStorage.setItem("expenseTime_" + uid, String(Date.now()));
                localStorage.setItem("editingIndex", cid);
                localStorage.setItem("editCampaignId", cid);
                window.location.href = "create.html";
            };

            document.getElementById("analyticsBtn").onclick = function() {
                window.location.href = "dashboard(combined).html?target=analytics";
            };

            // ✅ EXTEND DATE CALENDAR MODAL
            document.getElementById("extendBtn").onclick = function() {
                let currentDateValue = "";
                if (currentCampaign.targetDate) {
                    try {
                        currentDateValue = new Date(currentCampaign.targetDate).toISOString().split('T')[0];
                    } catch (e) {}
                }

                let modalHTML = `
                    <div id="extendModal" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); z-index:9999; display:flex; justify-content:center; align-items:center; backdrop-filter:blur(5px);">
                        <div class="glass section-card" style="background:white; padding:30px; text-align:center; max-width:90%; width:350px;">
                            <h3 style="color:#ff4d8d; margin-bottom:15px;">📅 Extend Date</h3>
                            <p style="color:#666; margin-bottom:15px; font-size:14px;">Select a new target date for your campaign.</p>
                            
                            <input type="date" id="newTargetDate" value="${currentDateValue}" style="width:100%; padding:14px; border:1px solid #ddd; border-radius:12px; margin-bottom:20px; font-family:'Poppins', sans-serif; font-size:16px; outline:none; color:#333;">
                            
                            <div style="display:flex; gap:10px;">
                                <button id="cancelExtend" style="flex:1; padding:12px; border:none; border-radius:12px; background:#f1f1f1; color:#333; font-weight:600; cursor:pointer;">Cancel</button>
                                <button id="confirmExtend" style="flex:1; padding:12px; border:none; border-radius:12px; background:linear-gradient(135deg, #ff4d8d, #ff7db1); color:white; font-weight:600; cursor:pointer;">Save Date</button>
                            </div>
                        </div>
                    </div>
                `;
                
                document.body.insertAdjacentHTML('beforeend', modalHTML);

                document.getElementById("cancelExtend").onclick = function() {
                    document.getElementById("extendModal").remove();
                };

                document.getElementById("confirmExtend").onclick = async function() {
                    let newDate = document.getElementById("newTargetDate").value;
                    if (newDate) {
                        let confirmBtn = document.getElementById("confirmExtend");
                        confirmBtn.innerText = "Saving...";
                        confirmBtn.disabled = true;

                        try {
                            let response = await fetch(API_URL, {
                                method: "POST",
                                headers: { "Content-Type": "text/plain;charset=utf-8" },
                                body: JSON.stringify({ 
                                    action: "extendCampaignDate", 
                                    data: { 
                                        campaignId: currentCampaign.campaignId || campaignId,
                                        newTargetDate: newDate,
                                        token: currentUser?.token || ""
                                    } 
                                })
                            });

                            let result = await response.json();

                            if (result.status === "Success") {
                                currentCampaign.targetDate = newDate;
                                alert("✅ Date updated successfully in database!");
                                document.getElementById("extendModal").remove();
                                renderCampaignPage(); 
                            } else {
                                alert("Error saving date: " + result.message);
                                confirmBtn.innerText = "Save Date";
                                confirmBtn.disabled = false;
                            }
                        } catch (error) {
                            console.error("Error extending date:", error);
                            alert("Network error. Could not connect to the database.");
                            confirmBtn.innerText = "Save Date";
                            confirmBtn.disabled = false;
                        }
                    }
                };
            };
            
            document.getElementById("deleteBtn").onclick = async function() {
                if (!confirm("⚠️ Delete this campaign permanently?")) return;
                try {
                    let response = await fetch(API_URL, {
                        method: "POST",
                        headers: { "Content-Type": "text/plain;charset=utf-8" },
                        body: JSON.stringify({
                            action: "deleteCampaign",
                            data: {
                                campaignId: currentCampaign.campaignId || campaignId,
                                userId: currentUser.userId || currentUser.id,
                                token: currentUser?.token || ""
                            }
                        })
                    });
                    let result = await response.json();
                    if (result.status === "Success") {
                        alert("🗑 Campaign Deleted.");
                        window.location.href = "dashboard(combined).html";
                    } else {
                        alert("❌ Error: " + result.message);
                    }
                } catch (err) {
                    alert("❌ Network error while deleting campaign.");
                }
            };
        }
        
        let reportSection = document.getElementById("reportSection");
        if (reportSection) reportSection.style.display = "none";

    } else {
        // --- GUESTS & REGULAR USERS ---
        if (currentCampaign.status === "Completed") {
            if (heroButtonsArea) {
                heroButtonsArea.innerHTML = `<div style="text-align: center; padding: 15px; background: #e8f5e9; border-radius: 12px; color: #2e7d32; font-weight: bold; font-size: 16px;">🎉 Campaign Goal Reached!</div>`;
            }
        } else if (isCampaignEnded === true) {
            if (heroButtonsArea) {
                heroButtonsArea.innerHTML = `<div style="text-align: center; padding: 15px; background: #ffe6f0; border-radius: 12px; color: #ff4d8d; font-weight: bold; font-size: 16px;">⏳ This campaign has ended.</div>`;
            }
        } else {
            if (isUserLoggedIn !== "true") {
                if (heroButtonsArea) {
                    heroButtonsArea.innerHTML = `<button class="donate-btn" id="donateBtn">🔐 Login to Donate</button>`;
                    document.getElementById("donateBtn").onclick = function() {
                        window.location.href = "login.html?redirect=" + encodeURIComponent("donate.html?id=" + (currentCampaign.campaignId || campaignId));
                    };
                }
            } else {
                if (heroButtonsArea) {
                    heroButtonsArea.innerHTML = `<button class="donate-btn" id="donateBtn">💖 Donate Now</button>`;
                    document.getElementById("donateBtn").onclick = function() {
                        window.location.href = "donate.html?id=" + encodeURIComponent(currentCampaign.campaignId || campaignId);
                    };
                }
            }
        }
    }


    /* =================================================================
       SECTION 6: REPORT CAMPAIGN LOGIC (BACKEND PERSISTED)
    ================================================================= */
    let reportBtn = document.querySelector(".report-btn");
    if (reportBtn !== null) {
        reportBtn.onclick = async function() {
            if (isUserLoggedIn !== "true") {
                alert("Please login to report a campaign.");
                window.location.href = "login.html?redirect=" + encodeURIComponent("campaigns.html?id=" + (currentCampaign.campaignId || campaignId));
                return;
            }

            let reason = prompt("Why are you reporting this campaign? (e.g., Fake, Inappropriate, Misleading)");
            if (reason === null || reason.trim().length < 5) {
                if (reason !== null) alert("Please enter at least 5 characters explaining the issue.");
                return;
            }

            reportBtn.disabled = true;
            try {
                const res = await apiPost("submitReport", {
                    token: authToken,
                    campaignId: currentCampaign.campaignId || campaignId,
                    type: "Campaign",
                    reason: reason.trim()
                });
                if (res && res.status === "Success") {
                    alert("🚨 " + (res.message || "Campaign reported successfully. Our team will review it."));
                } else {
                    alert("❌ " + ((res && res.message) || "Failed to submit report."));
                }
            } catch (err) {
                alert("❌ Network error submitting report. Please try again.");
            } finally {
                reportBtn.disabled = false;
            }
        };
    }

    /* =================================================================
       SECTION 7: SHARE BUTTONS AND QR LOGIC
    ================================================================= */
    let qrButton = document.querySelector(".share-btn.qr");
    if (qrButton) {
        if (isUserLoggedIn === "true") {
            qrButton.style.display = "inline-block";
            qrButton.onclick = function() {
                alert("UPI ID: " + (currentCampaign.upiId || "Not provided"));
            };
        } else {
            qrButton.style.display = "none";
        }
    }

    let copyButton = document.querySelector(".copy");
    if (copyButton) {
        copyButton.onclick = function() {
            navigator.clipboard.writeText(window.location.href);
            apiPost("incrementCampaignShare", { campaignId: currentCampaign.campaignId || campaignId }).catch(() => {});
            copyButton.innerHTML = "✅ Copied!";
            setTimeout(function() { copyButton.innerHTML = "🔗 Copy Link"; }, 2000);
        };
    }

    let whatsappButton = document.querySelector(".whatsapp");
    if (whatsappButton) {
        whatsappButton.onclick = function() {
            apiPost("incrementCampaignShare", { campaignId: currentCampaign.campaignId || campaignId }).catch(() => {});
            window.open("https://wa.me/?text=" + encodeURIComponent(window.location.href), "_blank", "noopener,noreferrer");
        };
    }

    /* =================================================================
       SECTION 8: SIMILAR CAMPAIGNS GENERATOR (LIVE DB FETCH)
    ================================================================= */
    let similarContainer = document.querySelector(".similar .campaigns");

    if (similarContainer !== null) {
        similarContainer.innerHTML = "<p style='text-align:center; width:100%; color:#666;'>Loading similar campaigns...</p>";

        async function loadSimilarCampaigns() {
            try {
                let response = await fetch(API_URL, {
                    method: "POST",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body: JSON.stringify({ action: "getAllCampaigns" }) 
                });
                
                let result = await response.json();
                
                if (result.status === "Success") {
                    let allDB_Campaigns = result.data || [];
                    let activeCampaignsToDisplay = [];

                    let currentCategory = currentCampaign.category ? currentCampaign.category.toLowerCase() : "";
                    let currentOccasion = currentCampaign.occasion ? currentCampaign.occasion.toLowerCase() : "";

                    for (let i = 0; i < allDB_Campaigns.length; i++) {
                        let c = allDB_Campaigns[i];
                        let isStatusActive = (c.status === "Active" || c.status === undefined);
                        let isNotCurrentCampaign = (c.campaignId !== currentCampaign.campaignId && c.campaignId !== campaignId);

                        if (isStatusActive && isNotCurrentCampaign) {
                            let matchScore = 0;
                            let cCategory = c.category ? c.category.toLowerCase() : "";
                            let cOccasion = c.occasion ? c.occasion.toLowerCase() : "";
                            
                            if (cCategory !== "" && cCategory === currentCategory) matchScore += 2;
                            if (cOccasion !== "" && cOccasion === currentOccasion) matchScore += 1;

                            c.matchScore = matchScore;
                            activeCampaignsToDisplay.push(c);
                        }
                    }

                    activeCampaignsToDisplay.sort((a, b) => b.matchScore - a.matchScore);

                    let topTwo = activeCampaignsToDisplay.slice(0, 2);

                    similarContainer.innerHTML = ""; 

                    if (topTwo.length === 0) {
                        similarContainer.innerHTML = "<p style='text-align:center; width:100%; color:#666;'>No similar campaigns right now.</p>";
                    } else {
                        for (let j = 0; j < topTwo.length; j++) {
                            let simCampaign = topTwo[j];
                            let simImage = getDriveImageUrl(simCampaign.giftImageUrl || simCampaign.image, 500, DEFAULT_GIFT_IMAGE);
                            let simHref = "campaigns.html?id=" + encodeURIComponent(simCampaign.campaignId || "");

                            similarContainer.innerHTML += `
                            <div class="glass card">
                                <div class="card-image"><img src="${escapeAttr(simImage)}" alt="${escapeAttr(simCampaign.gift || "Gift")}" onerror="this.onerror=null; this.src='${escapeAttr(DEFAULT_GIFT_IMAGE)}';"></div>
                                <div class="content">
                                    <h3 style="display:flex; align-items:center; flex-wrap:wrap;">
                                        ${escapeHtml(simCampaign.gift || "Gift Campaign")}
                                        ${simCampaign.verified ? `<span style="display:inline-flex;align-items:center;gap:4px;background:#e8f5e9;color:#2e7d32;font-size:12px;font-weight:600;padding:4px 10px;border-radius:20px;margin-left:8px;">✅ Admin Verified</span>` : ""}
                                    </h3>
                                    <p style="color:#ff4d8d; font-weight:500; margin-bottom:15px;">For ${escapeHtml(simCampaign.receiver || "Someone")} ❤️</p>
                                    <button class="view-similar-btn" data-href="${escapeAttr(simHref)}" style="width:100%; padding:12px; border:none; border-radius:12px; background:#ff4d8d; color:white; font-weight:600; cursor:pointer;">
                                        View Campaign
                                    </button>
                                </div>
                            </div>`;
                        }
                        similarContainer.querySelectorAll(".view-similar-btn").forEach((b) => {
                            b.addEventListener("click", () => {
                                window.location.href = b.dataset.href || "allCampaigns.html";
                            });
                        });
                    }
                } else {
                    similarContainer.innerHTML = "<p style='text-align:center; width:100%; color:#666;'>Could not load similar campaigns.</p>";
                }
            } catch (error) {
                console.error("Error fetching similar campaigns:", error);
                similarContainer.innerHTML = "<p style='text-align:center; width:100%; color:#666;'>Offline: Cannot load similar campaigns right now.</p>";
            }
        }

        loadSimilarCampaigns();
    }

    /* =================================================================
       SECTION 10: INSTA-STYLE 1-ON-1 DM LOGIC (BACKEND SYNCED)
    ================================================================= */
    let chatSection = document.getElementById("chatSection");
    let allowMessages = currentCampaign.receiveMessages !== false &&
        String(currentCampaign.receiveMessages).toLowerCase() !== "no" &&
        String(currentCampaign.receiveMessages).toUpperCase() !== "FALSE";

    if (isUserLoggedIn === "true" && currentUser !== null && chatSection !== null && allowMessages) {
        let isDonor = Boolean(currentCampaign.isDonor);
        if (!isDonor && donationsList.length > 0) {
            isDonor = donationsList.some(function(donation) {
                return donation.name === currentUser.name || donation.donorId === currentUser.email;
            });
        }

        if (isOwner || isDonor) {
            chatSection.style.display = "block";

            let chatSidebar = document.getElementById("chatSidebar");
            let contactList = document.getElementById("contactList");
            let chatMain = document.getElementById("chatMain");
            let chatTitle = document.getElementById("chatTitle");
            let chatSubtitle = document.getElementById("chatSubtitle");
            let chatMessagesList = document.getElementById("chatMessagesList");
            let chatInput = document.getElementById("chatInput");
            let sendChatBtn = document.getElementById("sendChatBtn");
            let backToContactsBtn = document.getElementById("backToContacts");

            const activeCampaignId = currentCampaign.campaignId || campaignId;
            const currentUid = String(currentUser.userId || currentUser.id || "");
            chatSubtitle.innerText = (currentCampaign.gift || "Gift") + " Campaign";

            let ownerThreads = [];
            let activeChatUserId = isOwner ? null : currentUid;
            let loadedMessages = [];

            function renderContacts() {
                if (!contactList) return;
                contactList.innerHTML = "";
                if (ownerThreads.length === 0) {
                    contactList.innerHTML = "<p style='padding:20px; color:#888; font-size:13px;'>No messages yet.</p>";
                    return;
                }

                ownerThreads.forEach(function(thread) {
                    let contactDiv = document.createElement("div");
                    contactDiv.className = "contact-item";
                    if (activeChatUserId === thread.threadUserId) contactDiv.classList.add("active");

                    const contactName = thread.threadUserName || thread.threadUserId || "Supporter";
                    contactDiv.innerHTML = `
                        <div class="contact-name">${escapeHtml(contactName)}</div>
                        <div class="contact-preview">${escapeHtml(thread.lastMessage || "")}</div>
                    `;

                    contactDiv.onclick = function() {
                        activeChatUserId = thread.threadUserId;
                        chatTitle.innerText = contactName;
                        if (window.innerWidth <= 768) {
                            chatSidebar.classList.add("hidden");
                            chatMain.classList.add("active");
                        }
                        renderContacts();
                        fetchAndRenderThread();
                    };
                    contactList.appendChild(contactDiv);
                });
            }

            function renderChat() {
                if (!chatMessagesList) return;
                chatMessagesList.innerHTML = "";
                if (isOwner && !activeChatUserId) {
                    chatMessagesList.innerHTML = "<p style='text-align:center; color:#888; margin-top:40px;'>Select a conversation to start messaging.</p>";
                    return;
                }
                if (loadedMessages.length === 0) {
                    chatMessagesList.innerHTML = "<p style='text-align:center; color:#888; margin-top:40px;'>Say hi to start the conversation! 👋</p>";
                } else {
                    loadedMessages.forEach(function(msg) {
                        let isSelf = String(msg.senderId || "") === currentUid;
                        let msgDiv = document.createElement("div");
                        msgDiv.className = "chat-msg " + (isSelf ? "self" : "other");
                        msgDiv.innerText = msg.message || msg.text || "";
                        chatMessagesList.appendChild(msgDiv);
                    });
                }
                chatMessagesList.scrollTop = chatMessagesList.scrollHeight;
            }

            async function fetchOwnerThreads() {
                try {
                    const res = await apiPost("getMyCampaignThreads", { token: authToken });
                    if (res && res.status === "Success" && Array.isArray(res.data)) {
                        ownerThreads = res.data.filter(t => t.campaignId === activeCampaignId);
                        renderContacts();
                    }
                } catch (e) {
                    console.warn("Could not load DM threads:", e);
                }
            }

            async function fetchAndRenderThread() {
                if (isOwner && !activeChatUserId) {
                    loadedMessages = [];
                    renderChat();
                    return;
                }
                try {
                    const res = await apiPost("getCampaignThread", {
                        token: authToken,
                        campaignId: activeCampaignId,
                        recipientId: isOwner ? activeChatUserId : undefined
                    });
                    if (res && res.status === "Success" && Array.isArray(res.data)) {
                        loadedMessages = res.data;
                        renderChat();
                    }
                } catch (e) {
                    console.warn("Could not load messages:", e);
                }
            }

            if (isOwner) {
                chatSidebar.style.display = "flex";
                chatTitle.innerText = "Select a message";
                renderChat();
                fetchOwnerThreads();
            } else {
                chatSidebar.style.display = "none";
                chatTitle.innerText = "Creator: " + (currentCampaign.creator || "Anonymous");
                fetchAndRenderThread();
            }

            if (backToContactsBtn) {
                backToContactsBtn.onclick = function() {
                    chatMain.classList.remove("active");
                    chatSidebar.classList.remove("hidden");
                    activeChatUserId = null;
                    loadedMessages = [];
                    chatTitle.innerText = "Select a message";
                    renderChat();
                    renderContacts();
                };
            }

            if (sendChatBtn) {
                sendChatBtn.onclick = async function() {
                    let text = chatInput.value.trim();
                    if (text === "") return;

                    if (isOwner && !activeChatUserId) {
                        alert("Please select a conversation first.");
                        return;
                    }

                    sendChatBtn.disabled = true;
                    try {
                        const res = await apiPost("sendCampaignMessage", {
                            token: authToken,
                            campaignId: activeCampaignId,
                            recipientId: isOwner ? activeChatUserId : undefined,
                            message: text
                        });
                        if (res && res.status === "Success") {
                            chatInput.value = "";
                            await fetchAndRenderThread();
                            if (isOwner) await fetchOwnerThreads();
                        } else {
                            alert("❌ " + ((res && res.message) || "Failed to send message."));
                        }
                    } catch (err) {
                        alert("❌ Network error sending message.");
                    } finally {
                        sendChatBtn.disabled = false;
                    }
                };
            }

            if (chatInput && sendChatBtn) {
                chatInput.addEventListener("keypress", function(event) {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        sendChatBtn.click();
                    }
                });
            }
        }
    }
}

// 🔥 THIS TRIGGERS THE FETCH TO GOOGLE SHEETS FIRST, THEN RENDERS THE PAGE!
loadCampaignData();

/* =================================================================
   SECTION 9: VISUAL EFFECTS (SCROLL, ZOOM, REVEAL, HEARTS)
================================================================= */
let navbar = document.querySelector(".navbar");
if (navbar !== null) {
    window.addEventListener("scroll", function() {
        if (window.scrollY > 40) {
            navbar.style.background = "rgba(255,255,255,.8)";
            navbar.style.backdropFilter = "blur(20px)";
            navbar.style.boxShadow = "0 15px 40px rgba(0,0,0,.12)";
        } else {
            navbar.style.background = "rgba(255,255,255,.35)";
            navbar.style.backdropFilter = "blur(15px)";
            navbar.style.boxShadow = "0 15px 40px rgba(0,0,0,.08)";
        }
    });
}

let mainImage = document.getElementById("giftImage");
if (mainImage !== null) {
    mainImage.onclick = function() { mainImage.classList.toggle("zoom"); };
}

let backBtn = document.querySelector(".back-btn");
if (backBtn !== null) {
    backBtn.addEventListener("click", function() { 
        setTimeout(function() {
            history.back(); 
        }, 150);
    });
}

let cardsToReveal = document.querySelectorAll(".section-card, .card");
if (cardsToReveal.length > 0) {
    let observer = new IntersectionObserver(function(entries) {
        entries.forEach(function(entry) {
            if (entry.isIntersecting === true) {
                entry.target.style.opacity = "1";
                entry.target.style.transform = "translateY(0)";
            }
        });
    });
    cardsToReveal.forEach(function(card) {
        card.style.opacity = "0";
        card.style.transform = "translateY(40px)";
        card.style.transition = ".7s";
        observer.observe(card);
    });
}

initFloatingHearts(18);
