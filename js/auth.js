// اختيار نوع الحساب: طالب أو شركة
let selectedRole = 'student'; 

const roleCards = document.querySelectorAll(".role-card");
const studentFields = document.getElementById("studentFields");
const companyFields = document.getElementById("companyFields");

if (roleCards.length) {
    roleCards.forEach(card => {
        card.addEventListener("click", () => {
            roleCards.forEach(c => c.classList.remove("active"));
            card.classList.add("active");
            selectedRole = card.dataset.role;

            if (selectedRole === "company") {
                studentFields?.classList.add("hidden");
                companyFields?.classList.remove("hidden");
            } else {
                companyFields?.classList.add("hidden");
                studentFields?.classList.remove("hidden");
            }
        });
    });
}

// إنشاء حساب
const signupForm = document.getElementById("signupForm");

if (signupForm) {
    signupForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        // بنجمع الحقول حسب نوع الحساب (نفس أسماء الحقول بالسيرفر)
        const payload = {
            role: selectedRole,
            email: document.getElementById('email').value,
            password: document.getElementById('password').value,
        };

        if (selectedRole === 'student') {
            payload.full_name = document.getElementById('fullName').value;
            payload.university = document.getElementById('university').value;
            payload.major = document.getElementById('major').value;
        } else {
            payload.provider_name = document.getElementById('companyName').value;
            payload.provider_type = document.getElementById('industry').value;
            payload.location = document.getElementById('city').value;
        }

        try {
            const response = await fetch(API_BASE + '/signup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                alert("تم إنشاء الحساب بنجاح! يمكنك الآن تسجيل الدخول.");
                window.location.href = "login.html";
            } else {
                const errData = await response.json();
                alert("خطأ في التسجيل: " + (errData.error || "تأكد من البيانات"));
            }
        } catch (error) {
            alert("فشل الاتصال بالسيرفر. تأكد من تشغيل Node.js");
        }
    });
}

// تسجيل دخول
const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;

        try {
            const response = await fetch(API_BASE + '/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (response.ok) {
                localStorage.setItem("tadreeb_user_id", data.user.id);
                localStorage.setItem("tadreeb_user_role", data.role);
                localStorage.setItem("tadreeb_user_name", data.user.name || "");
                
                if (data.role === 'student') {
                    window.location.href = "dashboards/student-dashboard.html";
                } else if (data.role === 'company') {
                    window.location.href = "dashboards/company-dashboard.html";
                } else if (data.role === 'admin') {
                    window.location.href = "dashboards/admin-dashboard.html";
                }
            } else {
                alert(data.error || "الايميل أو الباسورد غير صحيح");
            }
        } catch (error) {
            alert("حدث خطأ. تأكد من تشغيل السيرفر.");
        }
    });
}