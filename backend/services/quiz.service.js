const items = [];
module.exports = {
  findAll: async () => ({ items, total: items.length }),
  findById: async (id) => items.find((i) => i.id === id),
  create: async (data) => { const item = { id: String(Date.now()), ...data }; items.push(item); return item; },
  update: async (id, data) => { const i = items.find((x) => x.id === id); return i && Object.assign(i, data); },
  remove: async (id) => { const idx = items.findIndex((x) => x.id === id); return idx !== -1 && items.splice(idx, 1); },
};