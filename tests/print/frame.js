import { expect } from "vitest";
import { frameHtml } from "../../Library/allie-wake-up/Print/ui/engine.ts";

export async function makeFrame() {
  const f = document.createElement("iframe");
  f.style.cssText = "width:1000px;height:800px";
  const loaded = new Promise((r) =>
    f.addEventListener("load", r, { once: true }),
  );
  f.srcdoc = frameHtml();
  document.body.append(f);
  await loaded;
  return f.contentDocument;
}

export const textOf = (el) => el.textContent.replace(/\s+/g, " ").trim();

export const noOverflow = (d, name) => {
  for (const c of d.querySelectorAll(".content")) {
    expect(
      c.scrollHeight <= c.clientHeight + 1 &&
        c.scrollWidth <= c.clientWidth + 1,
      `${name}: a page overflows (content clipped)`,
    ).toBeTruthy();
  }
};
