import { Platform } from "react-native";
import { fetchProducts, finishTransaction, getAvailablePurchases, initConnection, requestPurchase, type Purchase } from "expo-iap";
import { STORE_PRODUCTS } from "@takeitback/shared";
import { callServer } from "./server";

// Premium through the App Store and Google Play. The server checks every purchase with Apple or Google
// (/api/apple/verify, /api/google/verify) before the plan turns on; only then is the transaction finished.
const android = Platform.OS === "android";

let ready: Promise<unknown> | null = null;
const connect = () => (ready ??= initConnection());

/** Sends a completed store purchase to the server, then finishes it with the store. Returns true when Premium is on. */
export async function confirmPurchase(purchase: Purchase): Promise<boolean> {
  const token = purchase.purchaseToken;
  if (!token) return false;
  const r = android
    ? await callServer<{ premium?: boolean }>("/api/google/verify", { kind: "subscription", purchaseToken: token })
    : await callServer<{ premium?: boolean }>("/api/apple/verify", { jws: token });
  await finishTransaction({ purchase, isConsumable: false });
  return Boolean(r.premium);
}

/** Starts the store's purchase sheet for monthly or yearly Premium. The result arrives in purchaseUpdatedListener. */
export async function buyPremium(plan: "monthly" | "yearly", userId: string) {
  await connect();
  if (android) {
    const products = await fetchProducts({ skus: [STORE_PRODUCTS.google.premium], type: "subs" });
    const p = (products ?? [])[0] as unknown as { subscriptionOfferDetailsAndroid?: { basePlanId: string; offerToken: string }[] } | undefined;
    const offer = p?.subscriptionOfferDetailsAndroid?.find((o) => o.basePlanId === STORE_PRODUCTS.google.basePlans[plan]);
    if (!offer) throw new Error("That plan isn't available right now.");
    await requestPurchase({
      request: { google: { skus: [STORE_PRODUCTS.google.premium], subscriptionOffers: [{ sku: STORE_PRODUCTS.google.premium, offerToken: offer.offerToken }], obfuscatedAccountId: userId } },
      type: "subs",
    });
  } else {
    await requestPurchase({ request: { apple: { sku: STORE_PRODUCTS.apple[plan], appAccountToken: userId } }, type: "subs" });
  }
}

/** "Restore purchases": sends every active store purchase to the server again. */
export async function restorePurchases(): Promise<boolean> {
  await connect();
  const purchases = (await getAvailablePurchases()) ?? [];
  let premium = false;
  for (const p of purchases) premium = (await confirmPurchase(p).catch(() => false)) || premium;
  return premium;
}
