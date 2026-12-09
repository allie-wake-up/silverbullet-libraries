import { describe, expect, it } from "vitest";
import { h, render } from "preact";
import { App } from "../../Library/allie-wake-up/Print/ui/components/app.tsx";
import { fontChoices } from "../../Library/allie-wake-up/Print/ui/fonts.ts";
import { mountDialog } from "../../Library/allie-wake-up/Print/ui/mount.ts";
import { dismiss } from "../../Library/allie-wake-up/Print/ui/host.ts";
import { SB_SONG } from "./fixtures.js";
import scss from "../../Library/allie-wake-up/Print/ui/print.scss?raw";

describe("print dialog", () => {
  const FONTS = {
    "system-serif": {
      name: "System serif",
      family: "ui-serif, Georgia, serif",
    },
    lora: { name: "Lora", family: "Lora, Georgia, serif" },
    commitmono: {
      name: "CommitMono",
      family: "CommitMono, mono",
      faces: [{ src: "Library/x/CM.otf", weight: 400 }],
    },
  };
  async function openDialog(extra = {}) {
    const prints = [];
    let api;
    const root = document.createElement("div");
    document.body.append(root);
    render(
      h(App, {
        html: SB_SONG,
        pageName: "Songs/Paper Lanterns",
        options: {},
        fonts: FONTS,
        print: (w) => prints.push(w),
        onDismiss: () => {},
        onReady: (a) => {
          api = a;
        },
        ...extra,
      }),
      root,
    );
    for (let i = 0; !api && i < 100; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    await api.settled();
    const q = (sel) => root.querySelector(sel);
    const button = (text) =>
      [...root.querySelectorAll("button")].find(
        (b) => b.textContent.trim() === text,
      );
    const frameDoc = () => q(".print-frame").contentDocument;
    const pages = () => frameDoc().querySelectorAll(".page").length;
    const values = () =>
      [...root.querySelectorAll(".print-value")].map((v) => v.textContent);
    const visible = (b) => !!b && !b.hidden;
    return {
      root,
      q,
      button,
      frameDoc,
      pages,
      values,
      visible,
      prints,
      settled: () => api.settled(),
      close: () => {
        render(null, root);
        root.remove();
      },
    };
  }

  it("ui opens with defaults and shows fit", async () => {
    const ui = await openDialog();
    expect(ui.pages()).toBe(2);
    expect(ui.values().join(" ")).toBe("12pt 1.35 1.0em 0.6in");
    expect(
      ui.visible(ui.button("Shrink to fit 1 page")),
      "fit hidden at 2 pages",
    ).toBeTruthy();
    expect(
      !ui.visible(ui.button("Grow to fill page")),
      "grow shown at 2 pages",
    ).toBeTruthy();
    expect(
      ui.q(".print-root .print-stage .print-frame") &&
        ui.q(".print-root .print-side"),
      "structure",
    ).toBeTruthy();
    ui.close();
  });

  it("ui fit then grow", async () => {
    const ui = await openDialog();
    ui.button("Shrink to fit 1 page").click();
    await ui.settled();
    expect(ui.pages()).toBe(1);
    expect(ui.values()[0]).toBe("9.5pt");
    expect(
      !ui.visible(ui.button("Shrink to fit 1 page")) &&
        ui.visible(ui.button("Grow to fill page")),
      "buttons after fit",
    ).toBeTruthy();
    expect(ui.q(".print-range").value).toBe("9.5");
    ui.button("Grow to fill page").click();
    await ui.settled();
    expect(ui.pages()).toBe(1);
    ui.close();
  });

  it("ui steppers step and stop at limits", async () => {
    const ui = await openDialog();
    const [, fontPlus, , lhPlus, psMinus, , mMinus] = [
      ...ui.root.querySelectorAll(".print-step"),
    ];
    lhPlus.click();
    await ui.settled();
    expect(ui.values()[1]).toBe("1.40");
    for (let i = 0; i < 20; i++) {
      psMinus.click();
    }
    for (let i = 0; i < 60; i++) {
      fontPlus.click();
    }
    for (let i = 0; i < 40; i++) {
      mMinus.click();
    }
    await ui.settled();
    expect(ui.values()[0]).toBe("36pt");
    expect(ui.values()[2]).toBe("0.0em");
    expect(ui.values()[3]).toBe("0.2in");
    const range = ui.q(".print-range");
    range.value = "10";
    range.dispatchEvent(new Event("input", { bubbles: true }));
    await ui.settled();
    expect(ui.values()[0]).toBe("10pt");
    ui.close();
  });

  it("ui selects and title change layout", async () => {
    const ui = await openDialog();
    const [cols, font, paper] = [...ui.root.querySelectorAll(".print-select")];
    const change = async (sel, v) => {
      sel.value = v;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      await ui.settled();
    };
    await change(cols, "2");
    expect(ui.pages()).toBe(1);
    await change(cols, "1");
    await change(paper, "legal");
    expect(
      Math.round(
        ui.frameDoc().querySelector(".page").getBoundingClientRect().height,
      ),
    ).toBe(14 * 96);
    await change(font, "lora");
    expect(
      getComputedStyle(
        ui.frameDoc().querySelector(".content"),
      ).fontFamily.startsWith("Lora"),
      "font not applied",
    ).toBeTruthy();
    const box = ui.q(".print-check input");
    box.click();
    await ui.settled();
    const first = ui.frameDoc().querySelector(".content").children;
    expect(first[0].textContent + "|" + first[1].textContent).toBe(
      "Paper Lanterns|Paper Lanterns",
    );
    ui.close();
  });

  it("ui starts from configured options", async () => {
    const ui = await openDialog({
      options: {
        fontSize: 99,
        columns: "2",
        paper: "a4",
        font: "commitmono",
        showTitle: true,
      },
    });
    expect(ui.values()[0]).toBe("36pt");
    const [cols, font, paper] = [...ui.root.querySelectorAll(".print-select")];
    expect(cols.value + " " + font.value + " " + paper.value).toBe(
      "2 commitmono a4",
    );
    expect(
      ui.q(".print-check input").checked,
      "title box unchecked",
    ).toBeTruthy();
    expect(
      ui
        .frameDoc()
        .getElementById("print-fonts")
        .textContent.includes(".fs/Library/x/CM.otf"),
      "face css missing",
    ).toBeTruthy();
    ui.close();
  });

  it("ui font choices sorted with free form", () => {
    expect(
      fontChoices(FONTS, "lora")
        .map((f) => f.name)
        .join(","),
    ).toBe("CommitMono,Lora,System serif");
    expect(
      fontChoices(FONTS, "Comic Sans MS")
        .map((f) => f.key)
        .join(","),
    ).toBe("Comic Sans MS,commitmono,lora,system-serif");
  });

  it("ui print waits for pending layout", async () => {
    const ui = await openDialog();
    const [, fontPlus] = [...ui.root.querySelectorAll(".print-step")];
    fontPlus.click();
    ui.button("Print").click();
    await ui.settled();
    expect(ui.prints.length).toBe(1);
    expect(ui.prints[0]).toBe(ui.q(".print-frame").contentWindow);
    expect(
      ui
        .frameDoc()
        .documentElement.style.getPropertyValue("--print-font-size") ===
        "12.5pt",
      "printed before relayout",
    ).toBeTruthy();
    ui.close();
  });

  it("ui uses silverbullet component classes", async () => {
    const ui = await openDialog();
    const has = (sel, cls) =>
      [...ui.root.querySelectorAll(sel)].every((el) =>
        el.classList.contains(cls),
      ) && ui.root.querySelector(sel);
    expect(
      has("[data-action=fit], [data-action=grow]", "sb-button"),
      "fit/grow not .sb-button",
    ).toBeTruthy();
    expect(
      has("[data-action=print]", "sb-button-primary"),
      "print not .sb-button-primary",
    ).toBeTruthy();
    expect(has("[data-step]", "sb-button"), "-/+ not .sb-button").toBeTruthy();
    expect(has("select", "sb-select"), "selects not .sb-select").toBeTruthy();
    expect(
      has("input[type=checkbox]", "sb-checkbox"),
      "checkbox not .sb-checkbox",
    ).toBeTruthy();
    ui.close();
  });

  it("ui frame scrollbar follows page", async () => {
    const html = document.documentElement;
    html.style.scrollbarColor = "rgb(1, 2, 3) transparent";
    try {
      const ui = await openDialog();
      const frameRoot = getComputedStyle(ui.frameDoc().documentElement);
      expect(frameRoot.scrollbarColor).toBe(
        getComputedStyle(html).scrollbarColor,
      );
      ui.close();
    } finally {
      html.style.scrollbarColor = "";
    }
  });

  it("ui frame color scheme follows page", async () => {
    const html = document.documentElement;
    html.style.colorScheme = "dark";
    try {
      const ui = await openDialog();
      const doc = ui.frameDoc();
      expect(getComputedStyle(doc.documentElement).colorScheme).toBe("dark");
      // The paper itself (text, task checkboxes) stays light, as it prints.
      expect(getComputedStyle(doc.querySelector(".page")).colorScheme).toBe(
        "light",
      );
      ui.close();
    } finally {
      html.style.colorScheme = "";
    }
  });

  it("ui slider fill tracks value", async () => {
    const ui = await openDialog();
    const range = ui.q("[data-stepper=fontSize] .print-range");
    // 12pt on 6..36 is 20% of the way along.
    expect(range.style.getPropertyValue("--print-fill")).toBe("20%");
    ui.q("[data-stepper=fontSize] [data-step='1']").click();
    await ui.settled();
    // 12.5pt
    expect(range.style.getPropertyValue("--print-fill")).toBe(
      (100 * 6.5) / 30 + "%",
    );
    expect(ui.q("[data-stepper=fontSize] .print-value").textContent).toBe(
      "12.5pt",
    );
    ui.close();
  });

  it("ui labels are text not html", async () => {
    const ui = await openDialog({
      fonts: { evil: { name: "<b>x</b>", family: "serif" } },
      options: { font: "evil" },
    });
    expect(
      !ui.root.querySelector(".print-side b"),
      "font name injected as HTML",
    ).toBeTruthy();
    ui.close();
  });

  it("ui escape in preview dismisses", async () => {
    let dismissed = 0;
    const ui = await openDialog({ onDismiss: () => dismissed++ });
    ui.frameDoc().dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    ui.root.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(dismissed).toBe(2);
    ui.close();
  });

  it("ui fonts come from dialog document", async () => {
    // In the plug the space's @font-face rules live in the panel's document,
    // which the dialog is given as `doc`; the preview must get them from there.
    const holder = document.createElement("iframe");
    const loaded = new Promise((r) =>
      holder.addEventListener("load", r, { once: true }),
    );
    holder.srcdoc =
      '<style>@font-face { font-family: "DocOnlyFont"; src: url("docfont.woff2"); }</style>';
    document.body.append(holder);
    await loaded;
    const ui = await openDialog({
      doc: holder.contentDocument,
      fonts: {
        ...FONTS,
        doconly: { name: "Doc only", family: "DocOnlyFont, serif" },
      },
      options: { font: "doconly" },
    });
    expect(
      ui
        .frameDoc()
        .getElementById("print-fonts")
        .textContent.includes("DocOnlyFont"),
      "font face not taken from the dialog's document",
    ).toBeTruthy();
    ui.close();
    holder.remove();
  });

  it("ui follows theme changes", async () => {
    // In the plug, SilverBullet applies the theme to the panel after it loads,
    // and again whenever the theme changes; the preview must follow.
    const holder = document.createElement("iframe");
    const loaded = new Promise((r) =>
      holder.addEventListener("load", r, { once: true }),
    );
    holder.srcdoc = "<p></p>";
    document.body.append(holder);
    await loaded;
    const root = holder.contentDocument.documentElement;
    const ui = await openDialog({ doc: holder.contentDocument });
    const bg = () =>
      ui.frameDoc().documentElement.style.getPropertyValue("--print-bg");
    expect(bg()).toBe("");
    root.style.setProperty("--root-background-color", "rgb(1, 2, 3)");
    await new Promise((r) => setTimeout(r, 50));
    await ui.settled();
    expect(bg()).toBe("rgb(1, 2, 3)");
    ui.close();
    holder.remove();
  });

  it("mount waits for linked font styles", async () => {
    // In the panel, SilverBullet's bundled fonts (Lora, Inter) come from a
    // <link>ed stylesheet that is still loading when the dialog's script runs.
    const holder = document.createElement("iframe");
    const loaded = new Promise((r) =>
      holder.addEventListener("load", r, { once: true }),
    );
    holder.srcdoc = "<p></p>";
    document.body.append(holder);
    await loaded;
    const link = holder.contentDocument.createElement("link");
    link.rel = "stylesheet";
    link.href = new URL(
      "/tests/print/linked-font.css?" + Date.now(),
      location.href,
    ).href; // fetched, so it loads later
    holder.contentDocument.body.append(link);
    const container = document.createElement("div");
    document.body.append(container);
    let api;
    await mountDialog(container, {
      html: SB_SONG,
      pageName: "Songs/A",
      options: { font: "linked" },
      fonts: { linked: { name: "Linked", family: "LinkedFont, serif" } },
      print: () => {},
      onDismiss: () => {},
      onReady: (a) => {
        api = a;
      },
      doc: holder.contentDocument,
    });
    for (let i = 0; !api && i < 100; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    await api.settled();
    const fd = container.querySelector(".print-frame").contentDocument;
    expect(
      fd.getElementById("print-fonts").textContent.includes("LinkedFont"),
      "linked @font-face missed",
    ).toBeTruthy();
    render(null, container);
    container.remove();
    holder.remove();
  });

  it("dismiss hands closing to the worker", async () => {
    // The panel can't refocus the editor itself: SilverBullet won't focus it
    // while the modal is open, and once the modal closes the panel is gone.
    const calls = [];
    await dismiss({
      invokeFunction: async (...args) => {
        calls.push(args.join(" "));
      },
    });
    expect(calls.join(", ")).toBe("print.closePrint");
  });

  it("focused dialog root draws no outline", async () => {
    const holder = document.createElement("iframe");
    const loaded = new Promise((r) =>
      holder.addEventListener("load", r, { once: true }),
    );
    holder.srcdoc = '<div id="print-root" tabindex="-1"></div>';
    document.body.append(holder);
    await loaded;
    const style = holder.contentDocument.createElement("style");
    style.textContent = scss.replace(/^\s*\/\/.*$/gm, "");
    holder.contentDocument.head.append(style);
    const root = holder.contentDocument.getElementById("print-root");
    root.focus();
    expect(
      root.matches(":focus-visible"),
      "setup: root should show focus like after a key press",
    ).toBeTruthy();
    expect(holder.contentWindow.getComputedStyle(root).outlineStyle).toBe(
      "none",
    );
    holder.remove();
  });
});
