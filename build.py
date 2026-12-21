#!/usr/bin/env python3
"""Assemble public/index.html from src/shell.html + src/pages/*.html, filling generated SVG fragments."""
import os, time, numpy as np
from scipy import stats as st
ROOT = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7)

def path(xs, ys): return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in zip(xs, ys))
def circles(xs, ys, r=3.2, style="fill:var(--t1)"):
    return "".join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" style="{style}"/>' for x, y in zip(xs, ys))

F = {}
x = np.linspace(-3.5, 3.5, 90); F["P_NORMAL"] = path(200 + x * 50, 160 - np.exp(-x**2/2) * 130)
t = np.linspace(0.001, 9, 80); k = 2.5; f = t**(k-1)*np.exp(-t); f /= f.max()
F["P_RIGHT"] = path(10 + t/9*180, 110 - f*90)
F["P_LEFT"] = path(610 - t/9*180, 110 - f*90)
s = np.linspace(-3, 3, 70); F["P_SYM"] = path(220 + (s+3)/6*180, 110 - np.exp(-s**2/2)*90)

def scatter(ox, rho, n=40):
    a = rng.normal(size=n); b = rho*a + np.sqrt(1-rho**2)*rng.normal(size=n)
    a = (a - a.min())/(a.max()-a.min()); b = (b - b.min())/(b.max()-b.min())
    return circles(ox + 20 + a*150, 130 - b*105)
F["SCAT_POS"] = scatter(10, 0.9); F["SCAT_NEG"] = scatter(220, -0.9); F["SCAT_NONE"] = scatter(430, 0.0)

q = (np.arange(1, 21) - .5)/20; z = st.norm.ppf(q); zx = (z - z.min())/(z.max()-z.min())
F["QQ_NORM"] = circles(25 + zx*160, 128 - (zx + rng.normal(0, .02, 20)).clip(0, 1)*106, style="fill:var(--t2)")
F["QQ_RIGHT"] = circles(235 + zx*160, 128 - ((np.exp(z) - np.exp(z).min())/(np.exp(z).max()-np.exp(z).min()))*106, style="fill:var(--t3)")
F["QQ_SHIFT"] = circles(445 + zx*160, 128 - (zx*0.75 + rng.normal(0, .015, 20)).clip(0, 1)*106, style="fill:var(--t4)")

strip = ""
for i, rho in enumerate([-1, -0.8, -0.4, 0, 0.4, 0.8, 1]):
    a = rng.normal(size=30); b = rho*a + np.sqrt(max(0, 1-rho**2))*rng.normal(size=30)
    a = (a-a.min())/(a.max()-a.min()); b = (b-b.min())/(b.max()-b.min())
    ox = 8 + i*93
    strip += f'<rect x="{ox}" y="6" width="84" height="84" rx="6" class="boxf"/>' + circles(ox + 6 + a*72, 84 - b*72, r=2.2) + f'<text x="{ox+42}" y="108" text-anchor="middle" font-size="12" font-weight="700">r = {rho}</text>'
F["CORR_STRIP"] = strip

maj = [(rng.uniform(25, 195), rng.uniform(40, 150)) for _ in range(32)]
mino = [(rng.uniform(140, 195), rng.uniform(45, 75)) for _ in range(8)]
def tri(x, y, r=6, st_="fill:var(--t3)"): return f'<path d="M{x:.1f} {y-r:.1f}l{r:.1f} {r*1.6:.1f}h{-2*r:.1f}z" style="{st_}"/>'
samp = "".join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4" style="fill:var(--muted)"/>' for x, y in maj) + "".join(tri(x, y) for x, y in mino)
srs = [maj[i] for i in (0, 3, 7, 11, 15, 19, 22, 26)]
samp += "".join(f'<circle cx="{x+220:.1f}" cy="{y:.1f}" r="4" style="fill:var(--muted)"/>' for x, y in srs)
strat_maj = [maj[i] for i in (1, 5, 9, 13, 17, 21, 25, 29)]; strat_min = [mino[i] for i in (0, 4)]
samp += "".join(f'<circle cx="{x+440:.1f}" cy="{y:.1f}" r="4" style="fill:var(--muted)"/>' for x, y in strat_maj) + "".join(tri(x+440, y) for x, y in strat_min)
F["SAMPLING"] = samp

a = rng.normal(size=60); b = 0.6*a + 0.25*rng.normal(size=60)
F["PCA_PTS"] = circles(160 + a*55, 115 - b*80, r=3, style="fill:var(--muted)")
F["SMOTE_MAJ"] = "".join(f'<circle cx="{rng.uniform(170,295):.1f}" cy="{rng.uniform(40,130):.1f}" r="4"/>' for _ in range(22)) + "".join(f'<circle cx="{rng.uniform(25,160):.1f}" cy="{rng.uniform(120,135):.1f}" r="4"/>' for _ in range(5))

pages = ["home", "videos", "t1", "t2", "t3", "t4", "formulas", "solve", "code", "flash", "tools", "practice", "mock"]
body = "\n".join(open(os.path.join(ROOT, "src/pages", p + ".html"), encoding="utf-8").read() for p in pages)
for kk, v in F.items(): body = body.replace("{{" + kk + "}}", v)
assert "{{" not in body, [l for l in body.split("\n") if "{{" in l][:3]
shell = open(os.path.join(ROOT, "src/shell.html"), encoding="utf-8").read()
out = shell.replace("{{PAGES}}", body).replace("{{V}}", str(int(time.time())))
open(os.path.join(ROOT, "public/index.html"), "w", encoding="utf-8").write(out)
print("built", len(out)//1024, "KB")
