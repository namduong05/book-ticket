/**
 * Compute seat price in VND rounded down to the nearest 1,000.
 * @param {number} basePrice
 * @param {'STANDARD' | 'VIP' | 'COUPLE'} seatType
 * @returns {number}
 */
export function seatPrice(basePrice, seatType) {
  let raw = basePrice;
  if (seatType === 'VIP') {
    raw = basePrice + 30_000;
  } else if (seatType === 'COUPLE') {
    raw = basePrice * 2;
  }
  return Math.floor(raw / 1000) * 1000;
}
