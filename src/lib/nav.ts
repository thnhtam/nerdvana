export const openBook = (id: string) => { location.hash = `#/read/${encodeURIComponent(id)}`; };
export const goShelf = () => { location.hash = '#/'; };
