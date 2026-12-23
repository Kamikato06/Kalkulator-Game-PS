import { element } from "../shared/dom.js";

/** Wraps each word in a span, so `motion.css` can bring the words in one after another. */
export function splitWords(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode);

  let index = 0;
  for (const text of texts) {
    const parts = text.data.split(/(\s+)/).filter(Boolean);
    text.replaceWith(
      ...parts.map((part) => {
        if (!part.trim()) return part;
        const word = element("span", "word");
        word.textContent = part;
        word.style.setProperty("--word", index++);
        return word;
      })
    );
  }
}
