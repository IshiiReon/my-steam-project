const signupForm = document.getElementById("signupForm");

if (signupForm) {
  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = signupForm.newUsername.value.trim();
    const password = signupForm.newPassword.value.trim();

    if (!username || !password) {
      alert("ユーザー名とパスワードを入力してください");
      return;
    }

    const res = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();
    alert(data.message);

    if (res.ok) {
      signupForm.reset();
      window.location.href = "/login.html";
    }
  });
}
