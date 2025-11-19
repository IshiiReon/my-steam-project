const logoutBtn = document.getElementById("logoutBtn");

if (logoutBtn) {
  logoutBtn.addEventListener("click", () => {
    if (confirm("ログアウトしますか？")) {
      localStorage.removeItem("username");
      alert("ログアウトしました");
      window.location.href = "/login.html";
    }
  });
}
