// TransWord · recorta la oración que rodea a lo seleccionado, para traducir
// la palabra con su contexto.

(() => {
  if (globalThis.TW_SENTENCE) return;

  const START = /(?:[.!?]["')\]]*\s+|[。！？]|\n\s*\n|\n(?=\s*[-*•\d]))/g;
  const END = /[.!?]["')\]]*(?=\s|$)|[。！？]|\n\s*\n|\n(?=\s*[-*•\d])/;

  // before / after: el texto que hay a cada lado de lo seleccionado.
  // selected: lo seleccionado, con los espacios que tenga en las puntas.
  // Devuelve { before, after } o null si alrededor no hay una frase.
  globalThis.TW_SENTENCE = (before, selected, after) => {
    let cut = 0;
    for (const m of before.matchAll(START)) cut = m.index + m[0].length;
    before = before.slice(cut);
    const stop = after.match(END);
    if (stop) after = after.slice(0, stop.index + (stop[0].trim() ? stop[0].length : 0));

    before = (before + selected.match(/^\s*/)[0]).replace(/\s+/g, " ").replace(/^ /, "").slice(-300);
    after = (selected.match(/\s*$/)[0] + after).replace(/\s+/g, " ").replace(/ $/, "").slice(0, 300);
    if ((before + after).replace(/[\s\p{P}]/gu, "").length < 6) return null;
    return { before, after };
  };
})();
