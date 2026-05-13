async function loadCompanyData() {
    const userId = localStorage.getItem("tadreeb_user_id");
    if (!userId) return;

    try {
        const response = await fetch(`${API_BASE}/internships?companyId=${userId}`);
        const listings = await response.json();
        
        renderCompanyDashboard(listings);
        
        if (typeof renderCompanyListings === "function") {
            renderCompanyListings(listings);
        }
    } catch (error) {
        console.error("company data fetch failed:", error);
    }
}

async function renderCompanyDashboard(listings) {
    const activeCountEl = document.getElementById("companyActiveCount");
    const activeStatsEl = document.querySelector(".company-stats article:nth-child(2) strong");
    
    if (activeCountEl) {
        activeCountEl.textContent = Array.isArray(listings) ? listings.length : 0;
    }
    if (activeStatsEl) {
        activeStatsEl.textContent = Array.isArray(listings) ? listings.length : 0;
    }
    
    renderRecentApplicants();
}

// قائمة المتقدمين — الداشبورد أو صفحات مفصّلة
async function renderRecentApplicants() {
    const softwareList = document.getElementById("softwareApplicantsList");
    const dataList = document.getElementById("dataApplicantsList");
    const dashboardRecent = document.getElementById("companyRecentApplicants");
    
    if (!softwareList && !dataList && !dashboardRecent) return;

    const companyId = localStorage.getItem("tadreeb_user_id");

    try {
        const response = await fetch(`${API_BASE}/applications/company?companyId=${companyId}`);
        const allApplicants = await response.json();

        let filteredApps = [];
        let targetContainer = null;
        let countEl = null;

        if (dashboardRecent) {
            targetContainer = dashboardRecent;
            filteredApps = allApplicants.slice(0, 5);
        } else if (softwareList) {
            filteredApps = allApplicants.filter(app =>
                (app.internship_title || "").toLowerCase().includes("software"));
            targetContainer = softwareList;
            countEl = document.getElementById("softwareApplicantsPageCount");
        } else if (dataList) {
            filteredApps = allApplicants.filter(app =>
                (app.internship_title || "").toLowerCase().includes("data"));
            targetContainer = dataList;
            countEl = document.getElementById("dataApplicantsPageCount");
        }

        if (countEl) {
            countEl.textContent = `${filteredApps.length} applicants`;
        }

        const pendingCount = allApplicants.filter(a => a.status === 'Pending').length;
        if (document.getElementById("companyPendingCount")) {
            document.getElementById("companyPendingCount").textContent = pendingCount;
        }

        if (filteredApps.length === 0) {
            targetContainer.innerHTML = "<p style='padding:20px'>No applicants found for this position.</p>";
            return;
        }

        if (dashboardRecent) {
            targetContainer.innerHTML = filteredApps.map(app => `
                <div class="table-row applicants-row">
                    <span>${app.student_name || "New Student"}</span>
                    <span>${app.internship_title || "---"}</span>
                    <span><b class="status ${tadreebStatusClass(app.status)}">${app.status || "Pending"}</b></span>
                    <span>${app.apply_date ? new Date(app.apply_date).toLocaleDateString() : "Today"}</span>
                </div>
            `).join("");
            return;
        }

        targetContainer.innerHTML = filteredApps.map(app => `
          <div class="applicant-card">
              <div class="applicant-status">
                  <b class="status ${tadreebStatusClass(app.status)}">${app.status}</b>
                  <span>${app.apply_date ? new Date(app.apply_date).toLocaleDateString() : 'Today'}</span>
              </div>
              <h2>${app.student_name || 'New Student'}</h2>
              <p>Major: ${app.student_major || 'CS'}</p>
              <p><small>Applied for: ${app.internship_title}</small></p>
              <div class="applicant-actions">
                  ${app.status === 'Pending' ? `
                      <button class="accept-btn" onclick="updateStatus(${app.application_id}, 'Approved')">✓ Accept</button>
                      <button class="reject-btn" onclick="updateStatus(${app.application_id}, 'Rejected')">× Reject</button>
                  ` : `<p>Status updated: <strong>${app.status}</strong></p>`}
              </div>
          </div>
        `).join("");
    } catch (error) {
        console.error("applicants fetch failed:", error);
    }
}

async function updateStatus(applicationId, newStatus) {
    try {
        const response = await fetch(`${API_BASE}/applications/${applicationId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });

        if (response.ok) {
            alert(`Application ${newStatus === 'Approved' ? 'Approved' : 'Rejected'} successfully`);
            renderRecentApplicants();
        }
    } catch (error) {
        console.error("status update failed:", error);
    }
}

// نشر فرصة جديدة
const postForm = document.getElementById("postInternshipForm");
if (postForm) {
    postForm.onsubmit = async (e) => {
        e.preventDefault();
        
        const titleInput = document.getElementById("internshipTitle");
        const descEl = document.getElementById("internshipDesc");
        const majorEl = document.getElementById("internshipMajor");
        const cityEl = document.getElementById("internshipCity");
        const workEl = document.getElementById("internshipWork");
        const durationEl = document.getElementById("internshipDuration");

        const textInputs = postForm.querySelectorAll('input[type="text"]');
        const selects = postForm.querySelectorAll("select");

        const title =
            titleInput?.value?.trim() ||
            textInputs[0]?.value?.trim() ||
            "";
        const description =
            descEl?.value?.trim() || postForm.querySelector("textarea")?.value?.trim() || "";
        const major =
            majorEl?.value ||
            selects[0]?.value ||
            "";
        const city =
            cityEl?.value ||
            selects[1]?.value ||
            "";
        const workType =
            workEl?.value ||
            selects[2]?.value ||
            "";
        const duration =
            durationEl?.value?.trim() ||
            textInputs[1]?.value?.trim() ||
            "";

        if (!title) {
            alert("Please enter a title.");
            return;
        }
        if (!major || major === "Select major") {
            alert("Please select a major.");
            return;
        }

        const data = {
            companyId: localStorage.getItem("tadreeb_user_id"),
            title,
            description,
            major,
            location: city && city !== "Select city" ? city : "Amman",
            duration,
            workType,
            category: workType || null,
        };

        try {
            const response = await fetch(`${API_BASE}/internships`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            const result = await response.json().catch(() => ({}));

            if (response.ok) {
                alert("Internship posted successfully! 🚀");
                setTimeout(() => location.href = "company-listings.html", 1500);
            } else {
                alert(result.error || "Failed to post internship");
            }
        } catch (error) {
            alert("Failed to post internship");
        }
    };
}

function setupLogout() {
    const logoutBtn = document.getElementById("companyLogoutBtn");
    if (logoutBtn) {
        logoutBtn.onclick = () => {
            ["tadreeb_user_id", "tadreeb_user_role", "tadreeb_user_name", "tadreeb_user_initials"].forEach((k) =>
                localStorage.removeItem(k)
            );
            window.location.href = "../index.html";
        };
    }
}

document.addEventListener("DOMContentLoaded", () => {
    loadCompanyData();
    setupLogout();
});
