// 管理者用：全ゲーム一覧取得
async function loadGames() {
const res = await fetch("/admin/games");
const games = await res.json();


const tbody = document.querySelector("#gameTable tbody");
tbody.innerHTML = "";


games.forEach((g) => {
const tr = document.createElement("tr");


tr.innerHTML = `
<td>${g.id}</td>
<td>${g.title}</td>
<td>${g.price}</td>
<td>${g.is_hidden ? "非公開" : "公開"}</td>
<td>
<button data-id="${g.id}" data-hidden="${g.is_hidden}">
${g.is_hidden ? "公開にする" : "非公開にする"}
</button>
</td>
`;


tbody.appendChild(tr);
});


attachToggleEvents();
}


// 公開/非公開トグル
function attachToggleEvents() {
document.querySelectorAll("button[data-id]").forEach((btn) => {
btn.addEventListener("click", async () => {
const id = btn.dataset.id;
const current = btn.dataset.hidden === "true";


const res = await fetch(`/admin/games/${id}/visibility`, {
method: "PUT",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ is_hidden: !current })
});


if (res.ok) {
loadGames(); // 更新後に再読み込み
} else {
alert("更新に失敗しました");
}
});
});
}


// 初期ロード
loadGames();