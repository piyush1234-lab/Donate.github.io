/*=========================================================
  GIFTBLOOM RESET PASSWORD PAGE SCRIPT (reset.js)
=========================================================*/
document.addEventListener("DOMContentLoaded", () => {
    const { apiPost, initFloatingHearts, showToast } = window.GiftBloom;

    initFloatingHearts(15);

    const urlParams = new URLSearchParams(window.location.search);
    const resetToken = (urlParams.get("token") || "").trim();

    if (!resetToken) {
        alert("Invalid or missing password reset link. Please request a new one.");
        window.location.href = "login.html";
        return;
    }

    const newPass = document.getElementById("newPass");
    const confirmPass = document.getElementById("confirmPass");
    const matchMsg = document.getElementById("matchMsg");
    const formEl = document.getElementById("newPasswordForm");
    const saveBtn = document.getElementById("saveBtn");

    function checkMatch() {
        if (!newPass || !confirmPass || !matchMsg) return;
        if (!confirmPass.value) {
            matchMsg.style.display = "none";
            return;
        }
        matchMsg.style.display = "block";
        if (newPass.value === confirmPass.value) {
            matchMsg.textContent = "✅ Passwords match";
            matchMsg.style.color = "#0b8a38";
        } else {
            matchMsg.textContent = "❌ Passwords do not match";
            matchMsg.style.color = "#d60000";
        }
    }

    if (newPass && confirmPass) {
        newPass.addEventListener("input", checkMatch);
        confirmPass.addEventListener("input", checkMatch);
    }

    if (formEl) {
        formEl.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!newPass || !confirmPass || !saveBtn) return;

            if (newPass.value !== confirmPass.value) {
                alert("Passwords do not match!");
                return;
            }
            if (newPass.value.length < 8) {
                alert("Password must be at least 8 characters long.");
                return;
            }

            const originalText = saveBtn.textContent;
            saveBtn.textContent = "Saving... ⏳";
            saveBtn.disabled = true;

            try {
                const result = await apiPost("updatePassword", {
                    token: resetToken,
                    newPassword: newPass.value
                });

                if (result && result.status === "Success") {
                    if (showToast) showToast("Password updated successfully!", "success");
                    alert("✅ " + (result.message || "Password updated successfully!") + " You can now login.");
                    window.location.href = "login.html";
                } else {
                    alert("❌ " + ((result && result.message) || "Failed to update password."));
                    saveBtn.textContent = originalText;
                    saveBtn.disabled = false;
                }
            } catch (error) {
                console.error("Reset password error:", error);
                alert("Connection error: " + (error.message || "Please try again."));
                saveBtn.textContent = originalText;
                saveBtn.disabled = false;
            }
        });
    }
});
