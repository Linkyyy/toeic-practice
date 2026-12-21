import { textCaretFromPoint } from "@/lib/lookup-caret";

// Ink follows the character or image under the start of a stroke when the page reflows.
export type InkAnchor =
  | { kind: "text"; node: number; offset: number }
  | { kind: "image"; index: number; reference?: string }
  | { kind: "surface" };
export type InkStroke = { anchor: InkAnchor; points: string };

interface InkTextPart {
  text: Text;
  node: number;
}

export function inkTextNodes(content: HTMLElement): InkTextPart[] {
  const nodes: InkTextPart[] = [];
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (walker.currentNode.parentElement?.closest("[data-pen-control], svg")) continue;
    nodes.push({ text: walker.currentNode as Text, node: nodes.length });
  }
  return nodes;
}

export function findInkAnchor(
  content: HTMLElement,
  nodes: InkTextPart[],
  target: EventTarget,
  x: number,
  y: number,
): InkAnchor {
  if (target instanceof HTMLImageElement) {
    const images = Array.from(content.querySelectorAll("img"));
    return { kind: "image", index: images.indexOf(target), reference: target.dataset.inkImage };
  }
  const caret = textCaretFromPoint(x, y);
  const part = caret && nodes.find((candidate) => candidate.text === caret.node);
  if (!part) return { kind: "surface" };
  return { kind: "text", node: part.node, offset: Math.min(caret.offset, part.text.length - 1) };
}

export function inkFrame(content: HTMLElement, nodes: InkTextPart[], anchor: InkAnchor) {
  const bounds = content.getBoundingClientRect();
  if (anchor.kind === "text") {
    const part = nodes.find(
      (candidate) =>
        candidate.node === anchor.node && anchor.offset >= 0 && anchor.offset < candidate.text.length,
    );
    if (part) {
      const offset = anchor.offset;
      const range = document.createRange();
      range.setStart(part.text, offset);
      range.setEnd(part.text, offset + 1);
      const glyph = range.getBoundingClientRect();
      if (glyph.height > 0)
        return {
          x: glyph.left - bounds.left,
          y: glyph.top - bounds.top,
          width: glyph.height,
          height: glyph.height,
        };
    }
    return null;
  }
  if (anchor.kind === "image") {
    const images = content.querySelectorAll("img");
    const image =
      anchor.reference === undefined
        ? images[anchor.index]
        : Array.from(images).find((image) => image.dataset.inkImage === anchor.reference);
    if (image?.naturalWidth && image.naturalHeight) {
      const rect = image.getBoundingClientRect();
      // Question images use object-fit: contain and can have space on either side.
      const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
      const width = image.naturalWidth * scale,
        height = image.naturalHeight * scale;
      if (scale > 0)
        return {
          x: rect.left - bounds.left + (rect.width - width) / 2,
          y: rect.top - bounds.top + (rect.height - height) / 2,
          width,
          height,
        };
    }
    if (anchor.reference !== undefined) return null;
  }
  return { x: 0, y: 0, width: bounds.width || 1, height: bounds.height || 1 };
}
