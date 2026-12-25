import { Check, Play } from "lucide-react";
import { ENTRY_TILE, type MealTile, type TilesLayout, type WorkoutTile, type WorkoutTileAction } from "@/lib/home-tiles";
import { photoUrl } from "@/lib/plan-setup-flow";
import "./today-tiles.css";

/** Presentation only: the same tiles draw on Home and in the preview-only sample. */
export function TilesRow({ layout, children, label = "Today" }: { layout: Pick<TilesLayout, "full">; children: React.ReactNode; label?: string }) {
  return <section aria-label={label} className={`tt-row${layout.full ? " full" : ""}`}>{children}</section>;
}

const DonePill = () => <span className="tt-done"><Check size={14} strokeWidth={3} aria-hidden />Done</span>;

export function WorkoutTileView({ tile, busy = false, onAction, onTap, tileRef }: {
  tile: WorkoutTile; busy?: boolean; onAction: (action: WorkoutTileAction) => void; onTap: () => void; tileRef?: React.Ref<HTMLDivElement>;
}) {
  const photo = tile.photo;
  return (
    <div ref={tileRef} className="tt workout" data-state={tile.state}>
      {photo ? (
        <div className="tt-photo" aria-hidden>
          {"url" in photo ? <img src={photo.url} alt="" /> : <img src={photoUrl(photo.name)} alt="" style={{ objectPosition: photo.position }} />}
        </div>
      ) : null}
      <button type="button" className="tt-tap" aria-label={`${tile.eyebrow}: ${tile.title}`} onClick={onTap} />
      {tile.done ? <DonePill /> : null}
      <div className="tt-body">
        <p className="tt-eyebrow">{tile.eyebrow}</p>
        <h2 className={`tt-title${tile.title.length > 11 ? " long" : ""}`}>{tile.title}</h2>
        {tile.lines.length ? <p className="tt-line">{tile.lines.map((l) => <span key={l}>{l}</span>)}</p> : null}
        <div className="tt-btns">
          <button type="button" disabled={busy} className={`tt-btn ${tile.button.tone}`} onClick={() => onAction(tile.button.action)}>
            {tile.button.action === "start" ? <Play size={14} fill="currentColor" aria-hidden /> : null}{tile.button.label}
          </button>
        </div>
      </div>
    </div>
  );
}

export function MealTileView({ tile, busy = false, onAction, onTap }: { tile: MealTile; busy?: boolean; onAction: (action: "recipe" | "ate" | "meals") => void; onTap: () => void }) {
  return (
    <div className="tt meal" data-state={tile.state}>
      {tile.photo ? <div className="tt-photo" aria-hidden><img key={tile.photo} src={tile.photo} alt="" className={tile.rotate ? "flip" : undefined} /></div> : null}
      <button type="button" className="tt-tap" aria-label={`${tile.eyebrow}: ${tile.title}`} onClick={onTap} />
      {tile.done ? <DonePill /> : null}
      <div key={tile.meal?.slot ?? "done"} className="tt-body swap">
        <p className="tt-eyebrow">{tile.eyebrow}</p>
        <h2 className="tt-title">{tile.title}</h2>
        {tile.line ? <p className="tt-line">{tile.line}</p> : null}
        <div className="tt-btns">
          {tile.buttons.map((b) => <button key={b.action} type="button" disabled={busy && b.action === "ate"} className={`tt-btn ${b.tone}`} onClick={() => onAction(b.action)}>{b.label}</button>)}
        </div>
      </div>
    </div>
  );
}

export function EntryTileView({ onGo }: { onGo: () => void }) {
  return (
    <div className="tt entry">
      <div className="tt-photo" aria-hidden><img src={photoUrl(ENTRY_TILE.photo)} alt="" style={{ objectPosition: ENTRY_TILE.position }} /></div>
      <button type="button" className="tt-tap" aria-label={ENTRY_TILE.title} onClick={onGo} />
      <div className="tt-body">
        <p className="tt-eyebrow">{ENTRY_TILE.eyebrow}</p>
        <h2 className="tt-title">{ENTRY_TILE.title}</h2>
        <p className="tt-line">{ENTRY_TILE.line}</p>
        <div className="tt-btns"><button type="button" className="tt-btn purple" onClick={onGo}>{ENTRY_TILE.button}</button></div>
      </div>
    </div>
  );
}

/** Holds the tiles' final size while they load, so nothing below jumps. */
export function TilesSkeleton({ count }: { count: 1 | 2 }) {
  return (
    <section aria-label="Loading today" aria-busy className={`tt-row${count === 1 ? " full" : ""}`}>
      {Array.from({ length: count }, (_, i) => <div key={i} className="tt skeleton" aria-hidden />)}
    </section>
  );
}
