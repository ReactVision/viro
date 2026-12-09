

// A card is 1.1 m wide, drawn to be read from about 2.2 m. For a reader much nearer or farther, scale its node.
export const CARD_W = 1.1;
export const PAD = 0.07;
export const TEXT_W = CARD_W - 2 * PAD;
export const BUTTON_W = 0.3;
export const BUTTON_H = 0.135;
export const BAR_H = 0.04;
export const TEXT_SCALE = 0.115;
// Card, highlights, text: drawn in this order whatever their depth, so text is never hidden by its card.
// An open dropdown draws over all of them, and a lit card's shadow under them.
export const ORDER = { shadow: 0, card: 1, highlight: 2, text: 3, popup: 4, popupText: 5 };
export const textStyle = { fontFamily: "sans-serif", textAlignVertical: "center" as const };
export const GAP = 0.04;
export const PANEL_PAD = 0.03;
