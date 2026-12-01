/**
 * In-memory state and cache manager.
 */
export const activeNumbers = new Map();
export const customerPlans = new Map();
export const pendingPurchases = new Map();
export const customerCart = new Map();
export const pendingDepositByUser = new Map();
export const pendingAdminConfigByUser = new Map();
export const pendingAdminUserAction = new Map();
export const pendingServiceSearchByUser = new Map();
export const pendingSmmOrderByUser = new Map();

/**
 * Clear user temporary SMM order state
 */
export function clearUserSmmState(userId) {
  pendingSmmOrderByUser.delete(String(userId));
}

/**
 * Clear user temporary purchase/cart state
 */
export function clearUserCartState(userId) {
  const key = String(userId);
  customerCart.delete(key);
  pendingPurchases.delete(key);
}

/**
 * Clear user deposit session
 */
export function clearUserDepositState(userId) {
  const key = String(userId);
  pendingDepositByUser.delete(key);
}
