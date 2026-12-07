"""Take Garuda Strikers screenshots with the VM-verified Playwright setup."""
import json
import os
from playwright.sync_api import sync_playwright

REPO = "/home/hatch/workspace/makefun-work/garuda-strikers-20261207"
BASE = "file:///home/hatch/workspace/makefun-work/garuda-strikers-20261207/game/index.html"
OUT = os.path.join(REPO, "screenshots")

with open(os.path.join(REPO, "shots.json")) as f:
    SHOTS = json.load(f)

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path="/home/hatch/.cache/ms-playwright/chromium-wrapper.sh",
        args=["--no-sandbox", "--disable-dev-shm-usage",
              "--allow-file-access-from-files"],
    )
    errors = []
    for shot in SHOTS:
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.on("console", lambda m, n=shot["name"]: errors.append(f"{n} console {m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e, n=shot["name"]: errors.append(f"{n} pageerror: {e}"))
        page.goto(BASE + shot["query"], wait_until="load")
        page.wait_for_function("window.__shotReady === true", timeout=30000)
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(OUT, shot["name"]), type="jpeg", quality=82)
        print("shot", shot["name"])
        page.close()
    browser.close()

print("console/page errors:", errors if errors else "none")
for name in sorted(os.listdir(OUT)):
    print(name, os.path.getsize(os.path.join(OUT, name)), "bytes")
