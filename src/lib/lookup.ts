import { textCaretFromPoint } from "./lookup-caret";

type Entry = [phonetic: string, definitions: string[]];
type Index = Record<string, Entry | string>;
let pending: Promise<Index> | undefined;

// Short original glosses for business terms missing from the pinned ECDICT CSV.
const supplements: Record<string, string> = {
  webinar: "n. 网络研讨会，线上讲座",
  preapproval: "n. 预先批准，事先核准",
  preapproved: "adj. 已预先批准的",
  homewares: "n. 家居用品",
  packhouse: "n. 农产品分拣包装厂",
  retendering: "n. 重新招标",
  nonurgent: "adj. 不紧急的",
  harbourside: "n. 港口沿岸，码头一带",
  webmail: "n. 可通过浏览器使用的电子邮件服务",
  barista: "n. 咖啡师",
  wayfinding: "n. 寻路，路线指引",
  cybersecurity: "n. 网络安全",
  chatbot: "n. 聊天机器人",
  onboarding: "n. 新员工入职培训，新用户引导",
  smartwatch: "n. 智能手表",
  interdepartmentally: "adv. 跨部门地，在部门之间",
};

// Load the licensed subset only after the first deliberate lookup. No selection
// or passage is sent to a third party when showing the inline definition.
async function loadIndex(): Promise<Index> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch("/lookup.json", { signal: controller.signal });
    if (!response.ok) throw new Error("Dictionary unavailable");
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

export async function definitionFor(word: string) {
  pending ??= loadIndex().catch((error) => {
    pending = undefined;
    throw error;
  });
  const index = await pending;
  const key = Object.hasOwn(index, word) ? word : word.replace(/'s$/, "");
  const match = index[key];
  const headword = typeof match === "string" ? match : key;
  const entry = index[headword];
  if (Array.isArray(entry)) {
    return { headword, phonetic: entry[0], definitions: entry[1], source: "ECDICT" };
  }
  const base = Object.hasOwn(supplements, key) ? key : key.replace(/s$/, "");
  if (!Object.hasOwn(supplements, base)) return null;
  return { headword: base, phonetic: "", definitions: [supplements[base]], source: "商务词汇" };
}

export function targetFor(node: Node | null) {
  const element = node instanceof Element ? node : node?.parentElement;
  if (element?.closest("[data-drawing], a, [data-no-lookup], textarea, input, select")) return null;
  return element?.closest("[data-lookup]");
}

export function selectedWord() {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return;
  const scope = targetFor(selection.anchorNode);
  if (!scope || scope !== targetFor(selection.focusNode)) return;
  const word = selection
    .toString()
    .trim()
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/^[^a-z]+|[^a-z]+$/g, "");
  if (/^[a-z]+(?:'[a-z]+)*$/.test(word) && word.length < 50) {
    return { word, bounds: selection.getRangeAt(0).getBoundingClientRect() };
  }
}

export function tappedWord(x: number, y: number, target: Node) {
  const scope = targetFor(target);
  if (!scope) return;
  const caret = textCaretFromPoint(x, y);
  if (!caret || !(caret.node instanceof Text) || !scope.contains(caret.node)) return;
  for (const match of caret.node.data.matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)*/g)) {
    const end = match.index + match[0].length;
    if (caret.offset < match.index || caret.offset > end) continue;
    // Browser caret APIs snap to the nearest text even in empty margins.
    const range = document.createRange();
    range.setStart(caret.node, match.index);
    range.setEnd(caret.node, end);
    for (const bounds of range.getClientRects()) {
      if (x >= bounds.left && x <= bounds.right && y >= bounds.top - 2 && y <= bounds.bottom + 2) {
        return { word: match[0].toLowerCase().replaceAll("’", "'"), bounds };
      }
    }
  }
}
