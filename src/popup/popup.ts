import { isPreference } from "../shared/quality";
import { createStorage } from "../shared/storage";
import type { Settings } from "../shared/settings";
import "./popup.css";

const storage = createStorage();

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in popup.html`);
  return element as T;
}

const select = byId<HTMLSelectElement>("quality");
const remember = byId<HTMLInputElement>("remember");
const status = byId<HTMLElement>("status");
let timer: ReturnType<typeof setTimeout> | undefined;

function flash(text: string, isError = false): void {
  status.textContent = text;
  status.classList.toggle("error", isError);
  clearTimeout(timer);
  timer = setTimeout(() => (status.textContent = ""), 1500);
}

function render(settings: Settings): void {
  select.value = settings.preferredQuality;
  remember.checked = settings.rememberManual;
}

async function save(partial: Partial<Settings>): Promise<void> {
  try {
    await storage.saveSettings(partial);
    flash("Saved");
  } catch {
    flash("Could not save", true);
  }
}

select.addEventListener("change", () => {
  if (isPreference(select.value)) void save({ preferredQuality: select.value });
});

remember.addEventListener("change", () => {
  void save({ rememberManual: remember.checked });
});

// A pick made on YouTube shows up here while the popup is open.
storage.onChange(() => void storage.loadSettings().then(render));
void storage.loadSettings().then(render);
