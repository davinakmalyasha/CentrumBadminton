import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { nextTabIndex } from "../src/components/app/ModalFocus";

/**
 * The manager UI is client-rendered and vitest runs in a node environment
 * (no DOM). Pure keyboard logic is imported directly; JSX-only regressions
 * are guarded by reading the source, because a missing `dark:` class or a
 * stray `sub()` on the trash button is exactly what these tests must catch.
 */
function source(relativePath: string): string {
  return readFileSync(new URL(`../${relativePath}`, import.meta.url), "utf8");
}

describe("nextTabIndex", () => {
  it("moves forward through the list", () => {
    expect(nextTabIndex(0, 3, false)).toBe(1);
    expect(nextTabIndex(1, 3, false)).toBe(2);
  });

  it("wraps from the last element to the first", () => {
    expect(nextTabIndex(2, 3, false)).toBe(0);
  });

  it("wraps backwards from the first element to the last", () => {
    expect(nextTabIndex(0, 3, true)).toBe(2);
  });

  it("handles focus that starts outside the dialog", () => {
    expect(nextTabIndex(-1, 3, false)).toBe(0);
    expect(nextTabIndex(-1, 3, true)).toBe(2);
  });

  it("returns -1 for an empty focusable list", () => {
    expect(nextTabIndex(0, 0, false)).toBe(-1);
  });
});

describe("POS cart bar (P1-15 / P1-25)", () => {
  const pos = source("src/components/app/kantin/KantinPos.tsx");

  it("clears the desktop sidebar and the mobile safe area", () => {
    expect(pos).toContain("lg:left-64");
    expect(pos).toContain("env(safe-area-inset-bottom)");
    expect(pos).toContain("lg:bottom-0");
  });

  it("reserves padding from the measured bar height instead of a fixed pb-40", () => {
    expect(pos).toContain("page.style.paddingBottom");
    expect(pos).toContain("getBoundingClientRect().height");
    expect(pos).not.toContain('className="space-y-4 pb-40"');
  });

  it("removes the whole line instead of decrementing quantity", () => {
    expect(pos).toContain("function remove(id: string)");
    expect(pos).toContain("onClick={() => remove(l.product.id)}");
    expect(pos).not.toMatch(/aria-label=\{`Hapus[^`]+`\}[\s\S]{0,180}sub\(/);
  });

  it("offers an undo for a removed line", () => {
    expect(pos).toContain("function undoRemove()");
    expect(pos).toContain("Urungkan");
  });

  it("keeps sold-out cards readable in dark mode", () => {
    expect(pos).toMatch(/out\s*\?\s*"[^"]*dark:bg-zinc-900[^"]*"/);
  });
});

describe("modals and focus management (P1-18)", () => {
  it("drawer uses the shared focus trap and a skip link exists", () => {
    const shell = source("src/components/app/AppShell.tsx");
    expect(shell).toContain("useModalFocus");
    expect(shell).toContain("Lewati ke konten utama");
    expect(shell).toContain('id="manager-main"');
  });

  it("logout dialog is a native dialog", () => {
    const dialog = source("src/components/app/LogoutDialog.tsx");
    expect(dialog).toContain("<dialog");
    expect(dialog).toContain(".showModal()");
  });

  it("AI popover traps focus and stays above the safe area", () => {
    const popover = source("src/components/app/AiChatPopover.tsx");
    expect(popover).toContain("useModalFocus");
    expect(popover).toContain("safe-area-inset-bottom");
  });
});

describe("offline and reconnect (lag/offline state)", () => {
  it("SW fallback is the self-contained static page, not a styled route", () => {
    const sw = source("public/sw.js");
    expect(sw).toContain('OFFLINE_URL = "/offline.html"');
    const offline = source("public/offline.html");
    // Inline styles only — no stylesheet that could fail to load offline.
    expect(offline).toContain("<style>");
    expect(offline).not.toContain("/_next/static");
    expect(existsSync(new URL("../src/app/offline/page.tsx", import.meta.url))).toBe(false);
  });

  it("offline page auto-reconnects: probes health and reloads itself", () => {
    const offline = source("public/offline.html");
    expect(offline).toContain('addEventListener("online"');
    expect(offline).toContain('fetch("/api/health"');
    expect(offline).toContain("location.reload()");
  });

  it("manager shows an offline pill and auto-refreshes on reconnect", () => {
    const guard = source("src/components/app/ConnectionGuard.tsx");
    expect(guard).toContain('addEventListener("online"');
    expect(guard).toContain('addEventListener("offline"');
    expect(guard).toContain("router.refresh()");
    const shell = source("src/components/app/AppShell.tsx");
    expect(shell).toContain("<ConnectionGuard />");
  });
});

describe("settings controls (P1-19 / P1-21 / P1-22)", () => {
  const forms = source("src/components/app/SettingsForms.tsx");

  it("rename-save is touch-visible and hover-only behind a fine pointer", () => {
    expect(forms).toContain("manager-rename-save");
    const css = source("src/app/globals.css");
    expect(css).toContain("@media (hover: hover) and (pointer: fine)");
    expect(css).toContain("@media (any-pointer: coarse)");
    expect(css).toContain(".group:hover .manager-rename-save");
  });

  it("new-staff password starts masked and has a show/hide control", () => {
    expect(forms).toContain('type={showPassword ? "text" : "password"}');
    expect(forms).toContain("Tampilkan password");
    expect(forms).toContain("Sembunyikan password");
  });

  it("new-court Plus button is named and 44px", () => {
    expect(forms).toContain('aria-label="Tambah lapangan"');
    expect(forms).toMatch(/aria-label="Tambah lapangan"[\s\S]{0,320}h-11 w-11/);
  });
});

describe("destructive actions ask for confirmation (P1-23)", () => {
  const files = [
    "src/components/app/SeriesControls.tsx",
    "src/components/app/DeletePaymentButton.tsx",
    "src/components/app/DeleteExpenseButton.tsx",
    "src/components/app/DeleteBlockButton.tsx",
    "src/components/app/BookingActions.tsx",
    "src/components/app/kantin/VoidSaleButton.tsx",
    "src/components/app/kantin/ProductForms.tsx",
  ];

  for (const file of files) {
    it(`${file} uses ConfirmActionButton`, () => {
      expect(source(file)).toContain("ConfirmActionButton");
    });
  }

  it("series end and booking cancel state the consequence", () => {
    expect(source("src/components/app/SeriesControls.tsx")).toContain("Akhiri langganan?");
    expect(source("src/components/app/BookingActions.tsx")).toContain("Batalkan booking?");
  });
});

describe("timeline and dark surfaces (P1-16 / P1-17 / P2)", () => {
  const timeline = source("src/components/app/TimelineGrid.tsx");

  it("labels every status in text, not colour alone", () => {
    expect(timeline).toContain("STATUS_LABEL");
    expect(timeline).toContain("Menunggu");
    expect(timeline).toContain("No-show");
    expect(timeline).toContain("Status:");
  });

  it("pending and no-show blocks have explicit dark text/surfaces", () => {
    expect(timeline).toMatch(/pending:[\s\S]{0,200}dark:bg-amber-500\/30/);
    expect(timeline).toMatch(/no_show:[\s\S]{0,200}dark:bg-red-950\/60/);
  });

  it("blokir meta text has a dark surface and light text", () => {
    const page = source("src/app/app/(protected)/blokir/page.tsx");
    expect(page).toContain("dark:bg-red-950/30");
    expect(page).toContain("dark:text-zinc-200");
  });
});

describe("P2 polish", () => {
  it("live panel refreshes its clock", () => {
    const panel = source("src/components/app/LapanganTerpakai.tsx");
    expect(panel).toContain("setInterval");
    expect(panel).toContain("visibilitychange");
  });

  it("push toggle surfaces failures inline", () => {
    const push = source("src/components/app/PushToggle.tsx");
    expect(push).toContain('role="alert"');
    expect(push).toContain("Notifikasi:");
  });

  it("dark manager paints the document canvas to stop overscroll flash", () => {
    const css = source("src/app/globals.css");
    expect(css).toContain("html:has(#manager-root .dark)");
  });
});
