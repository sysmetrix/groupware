(() => {
  const id = "bwyf-personal-month-close";
  if (document.getElementById(id)) return;
  const button = document.createElement("button");
  button.id = id;
  button.type = "button";
  button.textContent = "KPI 월마감";
  Object.assign(button.style, {
    position: "fixed", right: "18px", bottom: "100px", zIndex: "2147483000",
    background: "#15355c", color: "white", borderRadius: "8px", border: "1px solid #537393",
    padding: "10px 13px", font: "600 13px system-ui", cursor: "pointer",
  });
  button.addEventListener("click", (event) => {
    if (event.isTrusted) chrome.runtime.sendMessage({ type: "month-close-open" }).catch(() => {
      button.textContent = "새로고침 후 다시 열기";
    });
  });
  document.body.append(button);
})();
