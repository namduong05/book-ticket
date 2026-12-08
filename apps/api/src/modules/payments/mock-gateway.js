/**
 * Simulate an external payment gateway charge with 100-300ms latency.
 * @param {object} input
 * @param {number} input.amount
 * @param {'success' | 'fail'} [input.simulate='success']
 * @returns {Promise<{ ok: boolean, reason?: string }>}
 */
export async function chargeMockGateway({ simulate = 'success' }) {
  const delayMs = 100 + Math.floor(Math.random() * 200);
  await new Promise((resolve) => setTimeout(resolve, delayMs));

  if (simulate === 'fail') {
    return { ok: false, reason: 'Mock gateway declined payment' };
  }
  return { ok: true };
}
