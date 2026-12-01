import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Dumbbell, History, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { usePaywallPurchase, type PaywallPlan } from "@/lib/use-paywall-purchase";
import { FALLBACK_PRICES, yearlySavingsPercent } from "@/lib/trial-offer";
import { getTrialEndedSummary } from "@/lib/trial-ended.functions";
import { crewLineParts, renewsFinePrint, summaryTiles, trialEndedHeadline } from "@/lib/trial-ended-summary";
import "./NewTrialEndedPaywall.css";

/** New-version hard stop after the free week. No close button. */
export function NewTrialEndedPaywall({ firstName }: { firstName?: string | null }) {
  useHideBottomTabs();
  const navigate = useNavigate();
  const [plan, setPlan] = useState<PaywallPlan>("yearly");
  const { offerings, purchasing, error, subscribe, restore } = usePaywallPurchase(() => {
    // Blocked paywall: reload so the auth layout sees the active entitlement.
    window.location.reload();
  });
  const fetchSummary = useServerFn(getTrialEndedSummary);
  const summary = useQuery({ queryKey: ["trial-ended-summary"], queryFn: () => fetchSummary(), staleTime: 60_000 });

  const monthly = offerings?.monthly?.product ?? offerings?.monthlyProduct ?? null;
  const yearly = offerings?.annual?.product ?? offerings?.annualProduct ?? null;
  const priceMonthly = monthly?.priceString ?? FALLBACK_PRICES.monthly;
  const priceYearly = yearly?.priceString ?? FALLBACK_PRICES.yearly;
  const yearlyPerMonth =
    yearly?.pricePerMonthString ??
    (typeof yearly?.price === "number" && yearly.price > 0 ? `$${(yearly.price / 12).toFixed(2)}` : FALLBACK_PRICES.yearlyPerMonth);
  const savings = offerings ? yearlySavingsPercent(monthly?.price, yearly?.price) : 49;

  const data = summary.data;
  const head = trialEndedHeadline(data?.firstName ?? firstName);
  const tiles = data ? summaryTiles(data) : [];
  const line = data?.crew ? crewLineParts(data.crew.others.map((o) => o.name)) : null;
  const showCard = tiles.length > 0 || !!line;

  const scrollRef = useRef<HTMLDivElement>(null);
  const footRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [footH, setFootH] = useState(170);
  useEffect(() => {
    const sc = scrollRef.current, ft = footRef.current;
    if (!sc || !ft) return;
    const measure = () => {
      setFootH(ft.offsetHeight);
      setOverflow(sc.scrollHeight > sc.clientHeight + 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sc); ro.observe(ft);
    if (sc.firstElementChild) ro.observe(sc.firstElementChild);
    return () => ro.disconnect();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  }

  return (
    <div className="nte-root" data-overflow={overflow} style={{ ["--nte-foot-h" as string]: `${footH}px` }} role="dialog" aria-modal="true" aria-label="Your free week is over">
      <div ref={scrollRef} className="nte-scroll">
        <div className="nte-body">
          <h1 className="nte-h1">
            {head.line1}
            {head.name && (<><br />{head.name}</>)}
          </h1>
          <p className="nte-sub">Your free week is over. Pick a plan to keep everything going.</p>

          {showCard && (
            <div className="nte-card">
              {tiles.length > 0 && (
                <>
                  <div className="nte-kick">WHAT YOU'VE BUILT</div>
                  <div className="nte-stats" style={{ gridTemplateColumns: `repeat(${tiles.length},1fr)` }}>
                    {tiles.map((t) => (
                      <div key={t.label} className="nte-st"><b>{t.value}</b><span>{t.label}</span></div>
                    ))}
                  </div>
                </>
              )}
              {line && data?.crew && (
                <div className="nte-crew" style={tiles.length ? undefined : { marginTop: 0 }}>
                  <div className="nte-av">
                    {data.crew.others.slice(0, 3).map((o) => (
                      <i key={o.id} style={{ background: o.avatarColor }}>
                        {o.avatarUrl ? <img src={o.avatarUrl} alt="" /> : (o.name[0] ?? "").toUpperCase()}
                      </i>
                    ))}
                  </div>
                  <p><b>{line.bold}</b> in {data.crew.name} {line.verb}</p>
                </div>
              )}
            </div>
          )}

          <div className="nte-feat">
            <div className="nte-f"><span className="nte-ic"><Dumbbell size={16} /></span><div>Your next workout or meal, every day</div></div>
            <div className="nte-f"><span className="nte-ic"><History size={16} /></span><div>Every workout and meal you've logged</div></div>
            <div className="nte-f"><span className="nte-ic"><Users size={16} /></span><div>Your crews, streak and check-ins</div></div>
          </div>

          <div className="nte-plans" role="radiogroup" aria-label="Plan">
            <button type="button" role="radio" aria-checked={plan === "yearly"} className="nte-plan" onClick={() => setPlan("yearly")}>
              <span className="nte-rd" />
              <span style={{ flex: 1 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 16, fontWeight: 700 }}>Yearly</span>
                  {savings ? <span className="nte-bdg">SAVE {savings}%</span> : null}
                </span>
                <span style={{ display: "block", fontSize: 13, color: "#6B6660", marginTop: 2 }}>{priceYearly} a year</span>
              </span>
              <span>
                <span style={{ fontSize: 17, fontWeight: 800 }}>{yearlyPerMonth}</span>
                <span style={{ fontSize: 13, color: "#6B6660" }}>/mo</span>
              </span>
            </button>
            <button type="button" role="radio" aria-checked={plan === "monthly"} className="nte-plan" onClick={() => setPlan("monthly")}>
              <span className="nte-rd" />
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

      <div ref={footRef} className="nte-foot">
        {error ? <p className="nte-error">{error}</p> : null}
        <button type="button" className="nte-cta" disabled={purchasing} onClick={() => subscribe(plan)}>
          {purchasing ? "Starting..." : plan === "yearly" ? "Continue with Yearly" : "Continue with Monthly"}
        </button>
        <div className="nte-fine">{renewsFinePrint(plan, plan === "yearly" ? priceYearly : priceMonthly)}</div>
        <div className="nte-links">
          <button type="button" onClick={restore} disabled={purchasing}>Restore</button>
          <a href="https://pactara.lovable.app/terms" target="_blank" rel="noreferrer">Terms</a>
          <a href="https://pactara.lovable.app/privacy" target="_blank" rel="noreferrer">Privacy</a>
          <button type="button" onClick={signOut} disabled={purchasing}>Sign out</button>
        </div>
      </div>
    </div>
  );
}
