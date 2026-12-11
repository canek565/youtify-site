"use strict";

const engine = require("./track-engine.cjs");

function selectCatalogRecommendations(items, keyOf, limit) {
  const address = items.length && engine?.prepare_recommendations?.(items.length);
  if (address) {
    const keys = new Map();
    const data = new Float64Array(engine.memory.buffer, address, items.length * 4);
    items.forEach((item, index) => {
      const key = keyOf(item);
      if (!keys.has(key)) keys.set(key, keys.size);
      data.set([keys.get(key), 0, 0, 0], index * 4);
    });
    const count = engine.choose_recommendations(items.length, limit, 0);
    const selected = new Float64Array(engine.memory.buffer, address, count * 4);
    return Array.from({ length: count }, (_, index) => items[selected[index * 4 + 3]]);
  }
  const seen = new Set();
  return items.filter(item => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, limit);
}

module.exports = { selectCatalogRecommendations };
