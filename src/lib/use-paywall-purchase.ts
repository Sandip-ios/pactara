import { useEffect, useState } from "react";
import {
  getOfferings,
  purchasePackage,
  purchaseProduct,
  restorePurchases,
  type PactaraOfferings,
} from "@/lib/revenuecat";

export type PaywallPlan = "yearly" | "monthly";

/** Offerings, purchase (with retries), restore and error state shared by the paywalls. */
export function usePaywallPurchase(onPurchased: () => void) {
  const [offerings, setOfferings] = useState<PactaraOfferings | null>(null);
  const [loadingOfferings, setLoadingOfferings] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Never let a slow/hanging offerings fetch keep the CTA disabled.
    const safety = setTimeout(() => {
      if (!cancelled) setLoadingOfferings(false);
    }, 4000);
    (async () => {
      try {
        setLoadingOfferings(true);
        const result = await getOfferings();
        if (!cancelled) setOfferings(result);
      } catch (err) {
        console.error("[paywall] failed to load offerings", err);
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not connect to the App Store. Please try again.",
          );
        }
      } finally {
        if (!cancelled) setLoadingOfferings(false);
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(safety);
    };
  }, []);

  async function subscribe(plan: PaywallPlan) {
    if (purchasing) return;
    setPurchasing(true);
    setError(null);
    let pkg = plan === "yearly" ? offerings?.annual : offerings?.monthly;
    let product = plan === "yearly" ? offerings?.annualProduct : offerings?.monthlyProduct;
    if (!pkg && !product) {
      // Plans may still be loading (slow App Store) — fetch again before failing.
      for (let attempt = 0; attempt < 3 && !pkg && !product; attempt++) {
        try {
          const fresh = await getOfferings();
          if (fresh) {
            setOfferings(fresh);
            pkg = plan === "yearly" ? fresh.annual : fresh.monthly;
            product = plan === "yearly" ? fresh.annualProduct : fresh.monthlyProduct;
          }
        } catch (err) {
          console.error("[paywall] offerings retry failed", err);
        }
        if (!pkg && !product) await new Promise((r) => setTimeout(r, 1500));
      }
    }
    if (!pkg && !product) {
      setPurchasing(false);
      setError(
        "Apple did not return this subscription. Please try again later or contact support at hello@pactara.app.",
      );
      return;
    }
    try {
      const customerInfo = pkg ? await purchasePackage(pkg) : await purchaseProduct(product);
      if (customerInfo) onPurchased();
    } catch (err: any) {
      setError(err?.message ?? "Something went wrong. Please try again.");
    } finally {
      setPurchasing(false);
    }
  }

  async function restore() {
    try {
      const customerInfo = await restorePurchases();
      if (customerInfo) {
        window.location.reload();
      }
    } catch (err: any) {
      setError(err?.message ?? "Could not restore purchases.");
    }
  }

  return { offerings, loadingOfferings, purchasing, error, subscribe, restore };
}
