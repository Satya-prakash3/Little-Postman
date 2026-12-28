import { awards, canPlay, chapters, progress, type StoryBoards } from "../core/chapters";
import type { GameSave } from "../core/progression";
import "./storyBook.css";

type Page = "Deliveries" | "Stamps" | "Achievements" | "celebration";
const tabs = ["Deliveries", "Stamps", "Achievements"] as const;
const lock =
  '<svg aria-hidden="true" width="15" height="17" viewBox="0 0 16 18"><path d="M4 8V6a4 4 0 0 1 8 0v2" stroke="currentColor" stroke-width="2" fill="none"/><rect x="1" y="8" width="14" height="10" rx="3" fill="currentColor"/><circle cx="8" cy="12" r="1.5" fill="#faf4e6"/></svg>';
function landscape(index: number) {
  const winter = index === 2 || index === 6;
  const snow = winter ? "#fffdf2" : "#ebc780";
  return `<svg class="scenery" aria-hidden="true" viewBox="0 0 360 110" preserveAspectRatio="xMaxYMax meet">
 <circle cx="276" cy="32" r="20" fill="#fff1bf"/>
 <path class="clouds" fill="#fffaf0" opacity=".8" d="M82 35q6-15 20-10q12-26 32-2q22-3 22 12Z M206 17q6-11 13-8q10-14 21 0q14-2 15 8Z"/>
 <path fill="var(--accent)" opacity=".32" d="M0 100Q60 22 173 61Q232 78 360 21V110H0Z"/>
 <path fill="${winter ? "#edf6f9" : "#97ac79"}" d="M0 110Q123 29 360 85V110Z"/>
 <path fill="var(--accent)" d="M40 110Q167 89 360 59V110Z"/>
 <path d="M170 112Q162 96 232 82Q198 96 209 112" fill="${snow}"/>
 <g transform="translate(195 34)"><path d="M0 20h66v31H0Z" fill="#fff6dc"/><path d="M-6 21L12 1H56L73 21Z" fill="#a54834"/>
 <path d="M22 51V34a9 9 0 0 1 18 0v17M6 28h9v12H6zm43 0h10v12H49z" fill="#37483c"/>
 <rect x="22" y="8" width="19" height="11" fill="white"/><path d="M22 8l9.5 7L41 8" fill="none" stroke="#a54834" stroke-width="1.4"/></g>
 ${[106, 135, 300, 330].map((x, i) => `<g transform="translate(${x} ${i % 2 ? 47 : 32})"><path d="M0 46v20" stroke="#654832" stroke-width="5"/><path d="M0 0l-20 51h40Z" fill="#345e50"/><path d="M0 0l-10 25 10-4 10 4Z" fill="${winter ? "white" : "#578166"}"/></g>`).join("")}
 <path stroke="#634432" stroke-width="5" d="M268 85v20"/><rect x="257" y="69" width="23" height="23" rx="6" fill="#bc4930"/><path stroke="white" stroke-width="3" d="M261 78h15"/>
 </svg>`;
}

export class StoryBook {
  private dialog = document.createElement("dialog");
  private page: Page = "Deliveries";
  private chapter = 0;
  private save!: GameSave;
  private boards: StoryBoards;
  private play: (index: number) => void;
  private closed: (menu: boolean) => void;
  constructor(boards: StoryBoards, play: (index: number) => void, closed: (menu: boolean) => void) {
    this.boards = boards;
    this.play = play;
    this.closed = closed;
    const d = this.dialog;
    d.className = "story-book";
    d.setAttribute("aria-label", "Story book");
    document.body.append(d);
    d.onclick = (event) => {
      const button = (event.target as Element).closest("button");
      if (!button || button.disabled) return;
      const { action, level, tab } = button.dataset;
      if (level !== undefined) this.select(Number(level));
      else if (tab !== undefined) {
        this.page = tabs[Number(tab)];
        this.render();
      } else if (action === "campaign") {
        const url = new URL(window.location.href);
        if (this.boards.preview) url.searchParams.delete("campaign");
        else url.searchParams.set("campaign", "challenge");
        window.location.assign(url.href);
      } else if (action === "menu") this.close(true);
      else if (action === "close") this.close();
      else if (action === "next") this.select((this.chapter + 1) * this.boards.chapterSize);
      else if (action === "book") {
        this.page = "Deliveries";
        this.render();
      } else this.turn(action === "prev" ? -1 : 1);
    };
    d.oncancel = (e) => {
      e.preventDefault();
      this.close();
    };
    d.onkeydown = (e) => {
      e.stopPropagation();
      if (e.repeat && e.key === "Enter") {
        e.preventDefault();
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        this.turn(e.key === "ArrowLeft" ? -1 : 1);
      }
    };
  }
  get open() {
    return this.dialog.open;
  }
  destroy() {
    this.dialog.remove();
  }
  show(save: GameSave, index: number, celebrate = false) {
    this.save = save;
    this.chapter = Math.floor(Math.min(index, this.boards.count - 1) / this.boards.chapterSize);
    this.page = celebrate ? "celebration" : "Deliveries";
    this.dialog.showModal();
    this.render();
  }
  private close(menu = false) {
    this.dialog.close();
    this.closed(menu);
  }
  private select(index: number) {
    if (!canPlay(this.save, index, this.boards.count)) return;
    this.close();
    this.play(index);
  }
  private turn(by: number) {
    if (this.page === "Achievements" || this.page === "celebration") return;
    this.chapter = Math.max(0, Math.min(this.boards.count / this.boards.chapterSize - 1, this.chapter + by));
    this.render();
  }
  private tiles() {
    const album = this.page === "Stamps";
    return Array.from({ length: this.boards.chapterSize }, (_, offset) => {
      const i = this.chapter * this.boards.chapterSize + offset;
      const record = this.save.completedLevels[i];
      const earned = !!this.save.collectedStamps[i];
      const available = canPlay(this.save, i, this.boards.count);
      const current = i === this.save.unlockedLevel;
      const stars = record?.stars ?? 0;
      const hasStamp = earned || !!this.boards.get(i).stampCount;
      const status = available
        ? record?.completed
          ? `${stars} stars, best ${record.bestScore}`
          : "Play"
        : "Locked";
      const stamp = earned ? "Collected" : hasStamp ? "Stamp available" : "No stamp";
      const disabled = !available || (album && !hasStamp);
      return `<button data-level="${i}" ${disabled ? "disabled" : ""} class="delivery ${current ? "current" : ""} ${album ? "album" : ""} ${earned ? "earned" : ""}" aria-label="Delivery ${i + 1}, ${status}, ${stamp}" title="${status} · ${stamp}">
 ${
   album
     ? `<b>${!hasStamp ? "—" : earned ? chapters[this.chapter][4] : available ? "☆" : lock}</b><small>${i + 1}</small>`
     : `<b>${i + 1}</b>${earned ? '<i aria-hidden="true">✉</i>' : ""}<small>${!available ? lock : record?.completed ? "★".repeat(stars) + "☆".repeat(3 - stars) : "Play"}</small>`
 }
 </button>`;
    }).join("");
  }
  private render() {
    const d = this.dialog;
    const [classicTitle, classicCaption, accent, sky, mark] = chapters[this.chapter];
    const title = this.boards.preview
      ? ["Crossroads", "Ice and Ink", "One-Way Post"][this.chapter]
      : classicTitle;
    const caption = this.boards.preview
      ? [
          "Keep a route open to every ink.",
          "Plan your landing before stepping onto ice.",
          "Enter marked tiles in the arrow’s direction."
        ][this.chapter]
      : classicCaption;
    d.style.setProperty("--accent", accent);
    d.style.setProperty("--sky", sky);
    const all = progress(this.save, undefined, this.boards.count, this.boards.chapterSize),
      part = progress(this.save, this.chapter, this.boards.count, this.boards.chapterSize);
    const stampTotal = Array.from(
      { length: this.boards.chapterSize },
      (_, i) => this.boards.get(this.chapter * this.boards.chapterSize + i).stampCount
    ).reduce((sum, n) => sum + n, 0);
    const last = this.chapter === this.boards.count / this.boards.chapterSize - 1;
    const celebration = this.page === "celebration";
    const badges = awards(this.save).filter((_, i) => !this.boards.preview || [0, 1, 2, 4, 6].includes(i));
    const album = this.page === "Stamps";
    const featured =
      canPlay(this.save, this.save.unlockedLevel, this.boards.count) &&
      Math.floor(this.save.unlockedLevel / this.boards.chapterSize) === this.chapter;
    const nav = tabs
      .map((tab, i) => `<button data-tab="${i}" aria-pressed="${tab === this.page}">${tab}</button>`)
      .join("");
    const heading = `<div class="scene">${landscape(this.chapter)}<div><small>Chapter ${this.chapter + 1} / ${this.boards.count / this.boards.chapterSize}</small><h2>${title}</h2></div></div>`;
    d.innerHTML = `<section class="sheet">
 <header><button class="menu-link" data-action="menu">← Menu</button><span>★ ${all.stars}/${this.boards.count * 3} &nbsp; ✉ ${all.stamps}</span><button data-action="close" aria-label="Close book">×</button></header>
 ${
   celebration
     ? `${heading}<div class="celebrate"><b>${mark}</b><h2>${last ? `All ${this.boards.count} letters delivered!` : "Chapter complete!"}</h2>
 <p>${part.stars} / ${this.boards.chapterSize * 3} stars · Stamps ${part.stamps}/${stampTotal}</p>
 <p>${last ? "Your story is complete. Revisit any delivery to find missed stamps." : `Next chapter unlocked`}</p>
 <button data-action="book">View chapters</button> ${last ? "" : '<button class="primary" data-action="next">Next chapter →</button>'}</div>`
     : `<nav>${nav}</nav>
 <button class="campaign-switch" data-action="campaign">${this.boards.preview ? "Return to Classic Story" : "Try the 12-level Challenge Preview →"}</button>
 ${
   this.page === "Achievements"
     ? `<h2>Achievements · ${badges.filter((b) => b[3]).length} / ${badges.length}</h2>
 <div class="awards">${badges.map(([icon, name, description, won]) => `<div class="${won ? "won" : ""}"><b>${won ? icon : lock}</b><div><strong>${name}</strong><br>${description}</div><span>${won ? "✓" : ""}</span></div>`).join("")}</div>`
     : `${heading}<p class="caption">${album ? "Gold means collected. Choose ☆ to hunt for a stamp." : caption}</p>
 <div class="deliveries">${this.tiles()}</div>
 <footer><button data-action="prev" aria-label="Previous chapter" ${!this.chapter ? "disabled" : ""}>←</button>
 <div><strong>${part.done}/${this.boards.chapterSize} delivered · ★ ${part.stars}/${this.boards.chapterSize * 3}</strong><br>Stamps ${part.stamps}/${stampTotal}</div>
 <button data-action="forward" aria-label="Next chapter" ${last ? "disabled" : ""}>→</button></footer>
 ${featured ? `<button class="primary" data-level="${this.save.unlockedLevel}">${this.save.unlockedLevel ? "Continue" : "Start"} delivery ${this.save.unlockedLevel + 1} →</button>` : ""}`
 }`
 }
 </section>`;
    const focus = celebration ? "[data-action=book]" : "[aria-pressed=true]";
    (d.querySelector<HTMLButtonElement>(".primary") ?? d.querySelector<HTMLButtonElement>(focus))?.focus({
      preventScroll: true
    });
    d.scrollTop = 0;
  }
}
