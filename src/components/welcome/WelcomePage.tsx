import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { APP_STORE_URL } from "@/lib/quiz/saved-plan-copy";
import { useLightStatusBar } from "@/lib/use-light-status-bar";
import { COMPUTER_COLUMNS, computerPhoto, WELCOME_COLUMNS } from "@/lib/welcome-photos";
import { APP_STORE_QR } from "./app-store-qr";
import "./welcome.css";

/** Each column holds its photos three times, so one set can slide away without a gap. */
const COPIES = [0, 1, 2];

/** A photo that never arrives must not keep the others hidden. */
const PHOTO_WAIT_MS = 4000;

/** Decorative: the drift itself is CSS; this only says when to start, when to pause and how long one loop takes. */
function PhotoWall({ computer = false }: { computer?: boolean }) {
  const wall = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [showing, setShowing] = useState(true);

  useEffect(() => {
    const el = wall.current;
    if (!el) return;
    let alive = true;
    const show = () => { if (alive) setLoaded(true); };
    const firstSet = Array.from(el.querySelectorAll<HTMLImageElement>("img[data-first]"));
    void Promise.all(firstSet.map((img) => img.decode().catch(() => undefined))).then(show);
    const timer = setTimeout(show, PHOTO_WAIT_MS);

    // Same speed at every width: a set's height decides how long its loop takes.
    const measure = () => {
      for (const track of el.querySelectorAll<HTMLElement>(".wel-track")) {
        const height = track.offsetHeight / COPIES.length;
        if (height > 0) track.style.setProperty("--wel-loop", `${height / (computer ? 18 : 14)}s`);
      }
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);

    const onVisibility = () => setShowing(document.visibilityState === "visible");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      alive = false;
      clearTimeout(timer);
      sizes.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [computer]);

  return (
    <div ref={wall} className="wel-wall" aria-hidden="true" data-loaded={loaded} data-moving={loaded && showing}>
      <div className="wel-columns">
        {(computer ? COMPUTER_COLUMNS : WELCOME_COLUMNS).map((column, i) => (
          <div key={i} className="wel-column" style={{ marginTop: -column.start }}>
            <div className={`wel-track wel-${column.drift}`}>
              {COPIES.map((copy) => column.tiles.map((tile) => (
                <div key={`${copy}-${tile.src}`} className={tile.x === undefined ? "wel-tile" : "wel-tile wel-tall"}>
                  <img
                    src={computer ? computerPhoto(tile) : tile.src}
                    alt=""
                    decoding="sync"
                    draggable={false}
                    data-first={copy === 0 && i < 3 ? "" : undefined}
                    style={tile.x === undefined ? undefined : { objectPosition: `${tile.x}% 50%` }}
                  />
                </div>
              )))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

type Props = { variant: "app"; onStart: () => void } | { variant: "website" | "computer" };

/** The first page for someone new: `app` opens the signup, `website` is "/" on phones and tablets. */
export function WelcomePage(props: Props) {
  useLightStatusBar();
  const app = props.variant === "app";
  const computer = props.variant === "computer";
  return (
    <div className={`wel ${app ? "wel-app" : computer ? "wel-computer" : "wel-web"}`}>
      <div className="wel-page">
        <PhotoWall key={computer ? "computer" : "small"} computer={computer} />
        <header className="wel-top">
          <span className="wel-logo"><span>P</span>actara</span>
          {!app && <Link to="/login" className="wel-top-login">Log in</Link>}
        </header>
        <main className="wel-content">
          <h1>{computer ? <>Stop guessing<br />what to train<br />and eat</> : <>Stop guessing what<br />to train and eat</>}</h1>
          <p>Get workout and meal plans that fit you,{computer ? <br /> : " "}and a crew to keep you going.</p>
          {props.variant === "app"
            ? <button type="button" className="wel-button" onClick={props.onStart}>Get started</button>
            : <Link to="/quiz" className="wel-button">Get my free plan</Link>}
          {computer ? <a className="wel-qr" href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" aria-label="Get the iPhone app on the App Store, opens in a new tab">
            <span className="wel-qr-tile" aria-hidden="true" dangerouslySetInnerHTML={{ __html: APP_STORE_QR }} />
            <span><strong>Get the iPhone app</strong><span>Scan with your phone's camera</span></span>
          </a> : <div className="wel-second">
            {app
              ? <>Already a member? <Link to="/login">Log in</Link></>
              : <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer">Get the iPhone app</a>}
          </div>}
          {!computer && <div className="wel-legal">
            {app
              ? <>By continuing you agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</>
              : <><Link to="/terms">Terms</Link><span aria-hidden="true"> &nbsp;·&nbsp; </span><Link to="/privacy">Privacy Policy</Link></>}
          </div>}
        </main>
        {computer && <footer className="wel-footer"><Link to="/terms">Terms</Link><Link to="/privacy">Privacy Policy</Link><Link to="/support">Support</Link></footer>}
      </div>
    </div>
  );
}
