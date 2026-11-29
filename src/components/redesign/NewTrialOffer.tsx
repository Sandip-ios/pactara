import { useMemo, useState } from "react";
import { Bell, Check, LockKeyholeOpen, Star, X } from "lucide-react";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { usePaywallPurchase, type PaywallPlan } from "@/lib/use-paywall-purchase";
import {
  FALLBACK_PRICES,
  offerFinePrint,
  offerTimeline,
  trialDaysFromIntro,
  yearlySavingsPercent,
} from "@/lib/trial-offer";
import "./NewTrialOffer.css";

type Props = { onDismiss: () => void };

/** New-version intro offer: "How your free week works". */
export function NewTrialOffer({ onDismiss }: Props) {
  useHideBottomTabs();
  const [plan, setPlan] = useState<PaywallPlan>("yearly");
  const { offerings, purchasing, error, subscribe, restore } = usePaywallPurchase(onDismiss);

  const monthly = offerings?.monthly?.product ?? offerings?.monthlyProduct ?? null;
  const yearly = offerings?.annual?.product ?? offerings?.annualProduct ?? null;
  const priceMonthly = monthly?.priceString ?? FALLBACK_PRICES.monthly;
  const priceYearly = yearly?.priceString ?? FALLBACK_PRICES.yearly;
  const yearlyPerMonth =
    yearly?.pricePerMonthString ??
    (typeof yearly?.price === "number" && yearly.price > 0 ? `$${(yearly.price / 12).toFixed(2)}` : FALLBACK_PRICES.yearlyPerMonth);
  const savings = offerings ? yearlySavingsPercent(monthly?.price, yearly?.price) : 49;

  const selected = plan === "yearly" ? yearly : monthly;
  const trialDays = trialDaysFromIntro(selected?.introPrice ?? null);
  const timeline = useMemo(() => offerTimeline(new Date(), trialDays), [trialDays]);

  return (
    <div className="nto-root" role="dialog" aria-modal="true" aria-label="How your free week works">
      <button type="button" className="nto-close" aria-label="Close" onClick={onDismiss}>
        <X size={18} strokeWidth={2.2} />
      </button>
      <div className="nto-scroll">
        <div className="nto-body">
          <h1 className="nto-h1">
            How your free
            <br />
            week works
          </h1>
          <p className="nto-sub">No surprises. Cancel anytime.</p>

          <div className="nto-steps">
            <div className="nto-line-solid" />
            <div className="nto-line-dash" />
            <div className="nto-st">
              <div className="nto-dot" style={{ background: "#7C3AED" }}>
                <Check size={15} color="#fff" strokeWidth={3.2} />
              </div>
              <div style={{ paddingTop: 5 }}>
                <div className="nto-t" style={{ color: "#A8A29E", textDecoration: "line-through", fontWeight: 600 }}>
                  Account created
                </div>
              </div>
            </div>
            <div className="nto-st" style={{ marginTop: 14 }}>
              <div className="nto-dot" style={{ background: "#7C3AED", boxShadow: "0 0 0 5px #EDE4FF" }}>
                <LockKeyholeOpen size={15} color="#fff" strokeWidth={2.4} />
              </div>
              <div style={{ paddingTop: 5 }}>
                <div className="nto-t">
                  Today<span className="nto-d">Free week starts</span>
                </div>
                <div className="nto-s">Crews, check-ins, streaks and plans, all unlocked.</div>
              </div>
            </div>
            <div className="nto-st" style={{ marginTop: 16 }}>
              <div className="nto-dot" style={{ background: "#EDE4FF", color: "#7C3AED" }}>
                <Bell size={15} strokeWidth={2.4} />
              </div>
              <div style={{ paddingTop: 5 }}>
                <div className="nto-t">
                  {timeline.reminderLabel}
                  <span className="nto-d">Reminder</span>
                </div>
                <div className="nto-s">We'll let you know 2 days before it ends.</div>
              </div>
            </div>
            <div className="nto-st" style={{ marginTop: 16 }}>
              <div className="nto-dot" style={{ background: "#EDE4FF", color: "#7C3AED" }}>
                <Star size={15} fill="currentColor" strokeWidth={0} />
              </div>
              <div style={{ paddingTop: 5 }}>
                <div className="nto-t">
                  {timeline.planStartsLabel}
                  <span className="nto-d">Plan starts</span>
                </div>
                <div className="nto-s">Cancel before then and you pay nothing.</div>
              </div>
            </div>
          </div>

          <div className="nto-plans" role="radiogroup" aria-label="Plan">
            <button type="button" role="radio" aria-checked={plan === "yearly"} className="nto-plan" onClick={() => setPlan("yearly")}>
              <span className="nto-radio" />
              <span style={{ flex: 1 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 16, fontWeight: 700 }}>Yearly</span>
                  {savings ? <span className="nto-badge">SAVE {savings}%</span> : null}
                </span>
                <span style={{ display: "block", fontSize: 13, color: "#6B6660", marginTop: 2 }}>{priceYearly} a year</span>
              </span>
              <span>
                <span style={{ fontSize: 17, fontWeight: 800 }}>{yearlyPerMonth}</span>
                <span style={{ fontSize: 13, color: "#6B6660" }}>/mo</span>
              </span>
            </button>
            <button type="button" role="radio" aria-checked={plan === "monthly"} className="nto-plan" onClick={() => setPlan("monthly")}>
              <span className="nto-radio" />
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>Monthly</span>
                <span style={{ display: "block", fontSize: 13, color: "#6B6660", marginTop: 2 }}>Billed monthly</span>
              </span>
              <span>
                <span style={{ fontSize: 17, fontWeight: 800 }}>{priceMonthly}</span>
                <span style={{ fontSize: 13, color: "#6B6660" }}>/mo</span>
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="nto-foot">
        {error ? <p className="nto-error">{error}</p> : null}
        <button type="button" className="nto-cta" disabled={purchasing} onClick={() => subscribe(plan)}>
          {purchasing ? "Starting..." : "Start my free week"}
        </button>
        <div className="nto-fine">{offerFinePrint(plan, plan === "yearly" ? priceYearly : priceMonthly)}</div>
        <button type="button" className="nto-notnow" disabled={purchasing} onClick={onDismiss}>
          Not now
        </button>
        <div className="nto-links">
          <button type="button" onClick={restore} disabled={purchasing}>Restore</button>
          <a href="https://pactara.lovable.app/terms" target="_blank" rel="noreferrer">Terms</a>
          <a href="https://pactara.lovable.app/privacy" target="_blank" rel="noreferrer">Privacy</a>
        </div>
      </div>
    </div>
  );
}
