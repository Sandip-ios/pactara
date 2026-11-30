"""Builds widgets.html: the 8 approved Pactara widget boards (José, 2026-11-30).

Run:  python3 widgets.py  (writes widgets.html next to this file)
Each board is a 390x844 scene; open widgets.html?board=N or render with
Playwright (see README "iPhone widgets"). The SwiftUI in ../ must match these
sizes, paddings, radii, colors and font sizes/weights.
"""
from pathlib import Path

BASE_CSS = """
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Inter,sans-serif;-webkit-font-smoothing:antialiased;color:#1C1917;background:#111}
.scene{width:390px;height:844px;position:relative;overflow:hidden;display:none}
.scene.on{display:block}
.wall{position:absolute;inset:0;background:radial-gradient(120% 70% at 20% 10%,#C9B8FF 0%,#8B6CF0 35%,#3B1E8F 70%,#1A0F3D 100%)}
.wall.lock{background:radial-gradient(120% 80% at 70% 20%,#F4B98E 0%,#B46AA8 40%,#3A1F6E 75%,#140B2E 100%)}
.status{position:absolute;top:0;left:0;right:0;height:54px;display:flex;justify-content:space-between;align-items:center;padding:14px 34px 0 46px;color:#fff;font-weight:600;font-size:17px}
.w{background:#fff;border-radius:22px;box-shadow:0 10px 30px rgba(0,0,0,.25);position:absolute;overflow:hidden}
.sm{width:158px;height:158px;padding:13px}
.md{width:338px;height:158px;padding:13px 14px}
.tag{font-size:10px;font-weight:800;letter-spacing:.5px}
.mut{color:#78716C}
.av{width:24px;height:24px;border-radius:50%;border:2px solid #fff;margin-left:-8px;background-size:cover;background-position:center;position:relative}
.av:first-child{margin-left:0}
.av.out{filter:grayscale(1);opacity:.55}
.av .ck{position:absolute;right:-3px;bottom:-3px;width:11px;height:11px;border-radius:50%;background:#16A34A;border:1.5px solid #fff}
.row{display:flex;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:30px;padding:0 12px;border-radius:15px;font-size:12.5px;font-weight:700}
.big{font-size:34px;font-weight:800;letter-spacing:-1.3px;line-height:1}
.skel{background:#EFEAE4;border-radius:6px}
.label{position:absolute;color:rgba(255,255,255,.85);font-size:11px;font-weight:700;letter-spacing:.3px;text-transform:uppercase}
.title{position:absolute;left:26px;top:64px;color:#fff;font-size:15px;font-weight:800;letter-spacing:.4px}
"""

ICONS = {
    "cam": '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>',
    "play": '<svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M6 3l15 9-15 9z"/></svg>',
    "check": '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    "moon": '<svg width="18" height="18" viewBox="0 0 24 24" fill="#7C5CD6"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></svg>',
    "bell": '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
    "wifi-off": '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#78716C" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h.01M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.1-1.5M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 11.1 5M2 2l20 20"/></svg>',
}

# Any avatar photos: soft gradients stand in for member photos.
FACES = {
    "you": "linear-gradient(135deg,#FDBA74,#F97316)",
    "Jade": "linear-gradient(135deg,#A7F3D0,#059669)",
    "Ravi": "linear-gradient(135deg,#BFDBFE,#2563EB)",
    "Sam": "linear-gradient(135deg,#FBCFE8,#DB2777)",
}

def av(name, state="in", size=24):
    cls = "av" + ("" if state == "in" else " out")
    ck = '<span class="ck"></span>' if state == "in" else ""
    return f'<div class="{cls}" style="width:{size}px;height:{size}px;background-image:{FACES.get(name, FACES["Sam"])}">{ck}</div>'

def crew(states, size=24):
    return '<div class="row">' + "".join(av(n, s, size) for n, s in states) + "</div>"

KINDS = {"p": ("#7C3AED", "#fff"), "soft": ("#F1ECFF", "#6D28D9"), "o": ("#F97316", "#fff"), "g": ("#DCFCE7", "#15803D"), "w": ("#fff", "#1C1917")}

def btn(label, kind="p", icon=None, full=False):
    bg, fg = KINDS[kind]
    width = "width:100%;" if full else ""
    ic = ICONS[icon] if icon else ""
    return f'<div class="btn" style="background:{bg};color:{fg};{width}">{ic}{label}</div>'

def mut(t):
    return f'<div style="font-size:11px;font-weight:600;color:#78716C;margin-top:1px">{t}</div>'

def small(tag, tagc, big, sub, bottom, bg="#fff", fg="#1C1917", bigc=None, emoji="🔥", mid=""):
    size = 30 if len(big) > 3 else 34
    return (f'<div class="w sm" style="background:{bg};color:{fg}">'
            f'<div class="tag" style="color:{tagc}">{tag}</div>'
            f'<div class="row" style="gap:4px;margin-top:5px"><span class="big" style="color:{bigc or fg};font-size:{size}px">{big}</span><span style="font-size:19px">{emoji}</span></div>'
            f'<div style="font-size:12px;font-weight:700;margin-top:5px;line-height:1.22">{sub}</div>{mid}'
            f'<div style="position:absolute;left:13px;bottom:13px;right:13px">{bottom}</div></div>')

def med(inner, bg="#fff"):
    return f'<div class="w md" style="background:{bg}">{inner}</div>'

def head(left, right="12 🔥", c="#7C3AED"):
    return f'<div class="row" style="justify-content:space-between"><div class="tag" style="color:{c}">{left}</div><div style="font-size:12px;font-weight:800">{right}</div></div>'

def workout_row(title="Lower Body Strength", meta="3 exercises · 45 min", b=None):
    b = b or btn("Start", "p", "play")
    return (f'<div class="row" style="justify-content:space-between;margin-top:7px"><div>'
            f'<div style="font-size:15.5px;font-weight:800;letter-spacing:-.3px">{title}</div>{mut(meta)}</div>{b}</div>')

def meal_row(title="Lunch · Turkey taco bowl", pct=40, meta="2 of 5 meals · 85 g protein left", b=None, top=7):
    b = b if b is not None else btn("Ate it", "soft", "check")
    return (f'<div class="row" style="justify-content:space-between;gap:10px;margin-top:{top}px"><div style="flex:1;min-width:0">'
            f'<div style="font-size:13px;font-weight:700">{title}</div>'
            f'<div style="height:5px;border-radius:3px;background:#F0EDE9;margin-top:6px"><div style="height:5px;border-radius:3px;background:#F97316;width:{pct}%"></div></div>'
            f'{mut(meta)}</div>{b}</div>')

SEP = '<div style="height:1px;background:#F0EDE9;margin:9px 0"></div>'

def crew_strip(states, text, b='<div style="font-size:12px;font-weight:700;color:#7C3AED">Check in ›</div>'):
    return (f'<div class="row" style="position:absolute;left:14px;right:14px;bottom:12px;justify-content:space-between;background:#F7F4EF;border-radius:12px;padding:6px 8px 6px 9px">'
            f'<div class="row" style="gap:7px">{crew(states, 22)}<div style="font-size:11.5px;font-weight:700">{text}</div></div>{b}</div>')

def bottom_bar(left, b):
    return f'<div class="row" style="position:absolute;left:14px;right:14px;bottom:12px;justify-content:space-between">{left}{b}</div>'

YOU_IN = [("you", "in"), ("Jade", "out"), ("Ravi", "out")]
ALL_IN = [("you", "in"), ("Jade", "in"), ("Ravi", "in")]
ONE_IN = [("Jade", "in"), ("Ravi", "out"), ("you", "out")]
TWO_IN = [("Jade", "in"), ("Ravi", "in"), ("you", "out")]

def place_small(cards, title):
    out = [f'<div class="title">{title}</div>']
    for i, (label, html) in enumerate(cards):
        x = 26 if i % 2 == 0 else 206
        y = 104 + (i // 2) * 232
        out.append(f'<div style="position:absolute;left:{x}px;top:{y}px">{html}</div>')
        out.append(f'<div class="label" style="left:{x}px;top:{y + 166}px;width:158px">{label}</div>')
    return "".join(out)

def place_med(cards, title):
    out = [f'<div class="title">{title}</div>']
    for i, (label, html) in enumerate(cards):
        y = 104 + i * 232
        out.append(f'<div style="position:absolute;left:26px;top:{y}px;width:338px;height:158px">{html}</div>')
        out.append(f'<div class="label" style="left:26px;top:{y + 166}px">{label}</div>')
    return "".join(out)

def boards():
    b = []
    b.append(("SMALL · YOUR DAY", "wall", place_small([
        ("Morning, workout day", small("TODAY", "#7C3AED", "12", "Lower Body Strength", btn("Check in", "p", "cam", True), mid=mut("45 min · not in yet"))),
        ("Workout running", small("IN PROGRESS", "#7C3AED", "18:42", "Lower Body Strength", btn("Resume", "p", "play", True), emoji="", mid=mut("Exercise 2 of 3"))),
        ("Done, not checked in", small("WORKOUT DONE", "#15803D", "12", "Nice work. Check in so it counts.", btn("Check in", "p", "cam", True))),
        ("Evening, not in yet", small("STREAK AT RISK", "#FB923C", "3h", "left to keep your 12-day streak", btn("Check in now", "o", "cam", True), bg="#1C1917", fg="#fff", bigc="#FDBA74")),
        ("You're in, crew isn't", small("YOU'RE IN", "#15803D", "13", "day streak", crew(YOU_IN) + '<div style="font-size:11px;font-weight:700;color:#57534E;margin-top:5px">Waiting on Jade, Ravi</div>', bg="#F0FDF4")),
        ("Everyone in", small("YOU'RE IN", "#15803D", "13", "day streak", crew(ALL_IN) + '<div style="font-size:11.5px;font-weight:700;color:#15803D;margin-top:5px">Whole crew is in</div>', bg="#F0FDF4")),
    ], "SMALL · YOUR DAY")))
    b.append(("SMALL · PLANS AND STREAK", "wall", place_small([
        ("Meal plan only", small("NEXT MEAL", "#EA580C", "12", "Breakfast · Berry protein oats", btn("Ate it", "soft", "check", True), mid=mut("Meal plan only · 1 of 5"))),
        ("No plan", small("TODAY", "#7C3AED", "12", "day streak", btn("Check in", "p", "cam", True), mid=mut("Any workout counts"))),
        ("New member", small("DAY 1", "#7C3AED", "Start", "your streak today", btn("Check in", "p", "cam", True), emoji="✨")),
        ("Streak just ended", small("NEW STREAK", "#7C3AED", "0", "Your best was 21 days. Start again today.", btn("Check in", "p", "cam", True), emoji="")),
        ("Rest day", small("REST DAY", "#7C5CD6", "12", "streak is safe today", '<div style="font-size:10.5px;font-weight:700;color:#78716C;letter-spacing:.3px">TOMORROW</div><div style="font-size:12.5px;font-weight:700">Upper Body Push</div>', bg="#F5F1FF", emoji="🌙")),
        ("Plan complete", small("PLAN COMPLETE", "#15803D", "8 wks", "Build Muscle, done 🎉", btn("Pick next plan", "soft", None, True), emoji="")),
    ], "SMALL · PLANS AND STREAK")))
    signed_out = ('<div class="w sm"><div style="font-size:13px;font-weight:800"><span style="color:#7C3AED">P</span>actara</div>'
                  '<div style="font-size:13px;font-weight:700;margin-top:30px">Sign in to see your day</div>'
                  f'<div style="position:absolute;left:13px;bottom:13px;right:13px">{btn("Sign in", "p", None, True)}</div></div>')
    loading = ('<div class="w sm"><div class="skel" style="height:10px;width:40px"></div><div class="skel" style="height:30px;width:70px;margin-top:8px"></div>'
               '<div class="skel" style="height:10px;width:110px;margin-top:8px"></div><div class="skel" style="position:absolute;left:13px;right:13px;bottom:13px;height:30px;border-radius:15px"></div></div>')
    b.append(("SMALL · EDGE CASES", "wall", place_small([
        ("Signed out", signed_out),
        ("First load", loading),
        ("Offline", small("TODAY", "#7C3AED", "12", "Lower Body Strength", f'<div class="row" style="gap:5px">{ICONS["wifi-off"]}<span style="font-size:11px;font-weight:700;color:#78716C">Updated 8:02 AM</span></div>', mid=mut("45 min · not in yet"))),
        ("Plan paused", small("PLAN PAUSED", "#78716C", "12", "Build Muscle is paused", btn("Resume plan", "soft", None, True), mid=mut("Any workout still counts"))),
        ("Crew ended", small("CREW ENDED", "#78716C", "12", "Morning Crew wrapped up its pact", btn("Start a new pact", "soft", None, True))),
        ("Membership lapsed", small("MEMBERSHIP", "#78716C", "12", "Your plan is on hold", btn("Keep going", "p", None, True), mid=mut("Streak and crew are saved"))),
    ], "SMALL · EDGE CASES")))
    right_faces = f'<div class="row" style="gap:5px">{crew(ONE_IN, 18)}<span>1/3</span></div>'
    b.append(("MEDIUM · WHICH PLANS YOU HAVE", "wall", place_med([
        ("Both plans + crew", med(head("TODAY · WEEK 2 DAY 2", right_faces) + workout_row() + SEP + meal_row(meta="2 of 5 meals · 85 g left", top=0))),
        ("Workout plan only, with crew", med(head("TODAY · WEEK 2 DAY 2") + workout_row() + crew_strip(ONE_IN, "Morning Crew · 1 of 3 in"))),
        ("Meal plan only, with crew", med(head("TODAY · CLASSIC LEAN", c="#EA580C") + meal_row(title="Lunch · Turkey taco bowl") + crew_strip(ONE_IN, "Morning Crew · 1 of 3 in"))),
    ], "MEDIUM · WHICH PLANS YOU HAVE")))
    b.append(("MEDIUM · NO PLAN OR NO CREW", "wall", place_med([
        ("Crew, no plans", med(head("MORNING CREW") + f'<div class="row" style="gap:10px;margin-top:9px">{crew(ONE_IN, 34)}<div><div style="font-size:15px;font-weight:800">1 of 3 in</div>{mut("Jade checked in at 7:12")}</div></div>'
                                + bottom_bar('<div style="font-size:11.5px;font-weight:700;color:#7C3AED">Get a plan built for you ›</div>', btn("Check in", "p", "cam")))),
        ("Plans, no crew (solo)", med(head("TODAY · WEEK 2 DAY 2") + workout_row() + SEP + meal_row(meta="2 of 5 meals · 85 g left", top=0))),
        ("Brand new", med(head("WELCOME TO PACTARA", right="") + '<div style="font-size:17px;font-weight:800;margin-top:8px;line-height:1.2">Know what to do today.</div>' + mut("Answer a few questions and get a plan built for you.")
                          + bottom_bar(btn("Take the quiz", "soft"), btn("Check in", "p", "cam")))),
    ], "MEDIUM · NO PLAN OR NO CREW")))
    b.append(("MEDIUM · CREW MOMENTS", "wall", place_med([
        ("You're in, others not", med(head("YOU'RE IN · MORNING CREW", "13 🔥", "#15803D") + '<div style="font-size:16px;font-weight:800;margin-top:8px">Waiting on Jade and Ravi</div>' + mut("You checked in at 6:58 AM")
                                      + bottom_bar(crew(YOU_IN, 26), btn("Nudge them", "soft", "bell")), bg="#F0FDF4")),
        ("Others in, you not", med(head("JADE AND RAVI ARE IN", c="#EA580C") + '<div style="font-size:16px;font-weight:800;margin-top:8px">Your turn. Lower Body Strength.</div>' + mut("Crew streak: 9 days · needs everyone")
                                   + bottom_bar(crew(TWO_IN, 26), btn("Check in", "p", "cam")))),
        ("More than one crew", med('<div class="row" style="justify-content:space-between"><div style="font-size:12px;font-weight:800;color:#7C3AED">MORNING CREW ⌄</div><div style="font-size:12px;font-weight:800">12 🔥</div></div>'
                                   + f'<div class="row" style="gap:10px;margin-top:9px">{crew(ONE_IN, 34)}<div><div style="font-size:15px;font-weight:800">1 of 3 in</div>{mut("Also: Evening Lifters, 0 of 4 in")}</div></div>'
                                   + bottom_bar('<div style="font-size:11.5px;font-weight:600;color:#78716C">Pick the crew in Edit Widget</div>', btn("Check in", "p", "cam")))),
    ], "MEDIUM · CREW MOMENTS")))
    b.append(("MEDIUM · MOMENTS IN THE DAY", "wall", place_med([
        ("Workout running", med(head("IN PROGRESS", "18:42") + workout_row(meta="Exercise 2 of 3 · Romanian Deadlift", b=btn("Resume", "p", "play")) + SEP + meal_row(meta="2 of 5 meals · 85 g left", top=0))),
        ("Rest day", med(head("REST DAY · WEEK 2", c="#7C5CD6") + f'<div class="row" style="gap:8px;margin-top:7px">{ICONS["moon"]}<div><div style="font-size:15.5px;font-weight:800">Recover today. Streak is safe.</div>{mut("Tomorrow: Upper Body Push · 50 min")}</div></div>'
                         + SEP + meal_row(meta="Meals still count on rest days", top=0), bg="#F5F1FF")),
        ("Day complete", med(head("DAY COMPLETE", "13 🔥", "#15803D") + '<div style="font-size:16px;font-weight:800;margin-top:8px">Workout done. All 5 meals eaten.</div>' + mut("Tomorrow: Upper Body Push · Breakfast at 8")
                             + bottom_bar(crew(ALL_IN, 26), btn("See check-ins", "g")), bg="#F0FDF4")),
    ], "MEDIUM · MOMENTS IN THE DAY")))
    b.append(("LOCK SCREEN", "wall lock", lock_board()))
    return b

def ring(label, sub, progress):
    r, c = 25.5, 2 * 3.14159265 * 25.5
    prog = "" if progress is None else f'<circle cx="31" cy="31" r="{r}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="{c * progress:.1f} {c:.1f}" transform="rotate(-90 31 31)"/>'
    track = "" if progress is None else f'<circle cx="31" cy="31" r="{r}" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="5"/>'
    return (f'<div style="position:relative;width:62px;height:62px;border-radius:50%;background:rgba(255,255,255,.16);color:#fff">'
            f'<svg width="62" height="62" style="position:absolute;inset:0">{track}{prog}</svg>'
            f'<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">'
            f'<div style="font-size:15px;font-weight:800;line-height:1">{label}</div><div style="font-size:8.5px;font-weight:700;opacity:.85;margin-top:2px">{sub}</div></div></div>')

def rect(l1, l2, l3, urgent=False):
    bg = "rgba(255,255,255,.24)" if urgent else "rgba(255,255,255,.16)"
    return (f'<div style="width:160px;height:62px;border-radius:15px;background:{bg};padding:8px 11px;color:#fff">'
            f'<div style="font-size:10.5px;font-weight:800;opacity:.9">{l1}</div><div style="font-size:13px;font-weight:800">{l2}</div>'
            f'<div style="font-size:10.5px;font-weight:600;opacity:.85">{l3}</div></div>')

def lock_board():
    out = ['<div class="title">LOCK SCREEN</div>',
           '<div style="position:absolute;top:96px;left:0;right:0;text-align:center;color:#fff;font-size:20px;font-weight:600">Monday, November 30</div>',
           '<div style="position:absolute;top:120px;left:0;right:0;text-align:center;color:#fff;font-size:92px;font-weight:700;letter-spacing:-2px;line-height:1">9:41</div>']
    rings = [("1/3", "CREW", 1 / 3), ("2/5", "MEALS", 0.4), ("12", "STREAK", 0.0), ("🌙", "REST", None)]
    for i, (l, s, p) in enumerate(rings):
        out.append(f'<div style="position:absolute;left:{30 + i * 86}px;top:250px">{ring(l, s, p)}</div>')
    rects = [("TODAY", "Lower Body Strength", "45 min · lunch next", False), ("NEXT MEAL", "Turkey taco bowl", "520 cal · 34 g protein", False),
             ("TODAY", "Any workout counts", "Check in to keep it going", False), ("⚠ 2H 47M LEFT", "12-day streak at risk", "Jade and Ravi are in", True),
             ("✓ DONE TODAY", "13-day streak", "Next: Upper Body Push", False), ("REST DAY", "Streak is safe", "Next: Upper Body Push", False)]
    for i, (a, b2, c, u) in enumerate(rects):
        x = 26 if i % 2 == 0 else 204
        y = 350 + (i // 2) * 84
        out.append(f'<div style="position:absolute;left:{x}px;top:{y}px">{rect(a, b2, c, u)}</div>')
    return "".join(out)

def build():
    scenes = []
    for i, (name, wall, inner) in enumerate(boards()):
        scenes.append(f'<div class="scene{" on" if i == 0 else ""}" data-board="{i + 1}" data-name="{name}"><div class="{wall}"></div>'
                      f'<div class="status"><span>9:41</span><span>●●● ▮</span></div>{inner}</div>')
    script = ("<script>const n=Number(new URLSearchParams(location.search).get('board')||1);"
              "document.querySelectorAll('.scene').forEach(s=>s.classList.toggle('on',Number(s.dataset.board)===n));</script>")
    html = ('<!doctype html><html><head><meta charset="utf-8"><title>Pactara widgets</title>'
            '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700;800&display=swap">'
            f'<style>{BASE_CSS}</style></head><body>{"".join(scenes)}{script}</body></html>')
    Path(__file__).with_name("widgets.html").write_text(html, encoding="utf-8")

if __name__ == "__main__":
    build()
