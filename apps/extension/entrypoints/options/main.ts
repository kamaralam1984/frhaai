import "../../src/ui.css";
import { defaultSettings, getSettings, saveSettings } from "../../src/messages";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function load() {
  const s = await getSettings();
  $<HTMLTextAreaElement>("blocklist").value = s.blocklist.join("\n");
  const ul = $("disabled");
  ul.innerHTML = "";
  if (!s.disabledSites.length) ul.innerHTML = "<li>None</li>";
  for (const h of s.disabledSites) {
    const li = document.createElement("li");
    li.textContent = `${h} `;
    const b = document.createElement("button");
    b.textContent = "Turn back on";
    b.onclick = async () => {
      const cur = await getSettings();
      await saveSettings({ ...cur, disabledSites: cur.disabledSites.filter((x) => x !== h) });
      void load();
    };
    li.append(b);
    ul.append(li);
  }
}

$("save").onclick = async () => {
  const lines = $<HTMLTextAreaElement>("blocklist").value.split("\n").map((l) => l.trim()).filter(Boolean);
  await saveSettings({ ...(await getSettings()), blocklist: lines });
  $("saved").textContent = "Saved";
  setTimeout(() => ($("saved").textContent = ""), 1500);
};
$("forget").onclick = async () => {
  await chrome.storage.local.clear();
  await saveSettings(defaultSettings);
  $("saved").textContent = "Calibration and settings deleted";
  void load();
};
void load();
