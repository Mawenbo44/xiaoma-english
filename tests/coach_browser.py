"""Local browser flows with intercepted API responses and no real credentials."""

import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    page = b.new_page(viewport={"width": 320, "height": 750}, reduced_motion="reduce")
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    calls = []
    usage = {
        "cost": 0,
        "cap": 50,
        "calls": 0,
        "tokens": 0,
        "budget": 1000000,
        "held": 0,
    }

    def intercept(route):
        path = route.request.url.split("/")[-1]
        data = {"session": "test", "usage": usage}
        if path == "learn":
            assert route.request.headers.get("x-session") == "test"
            calls.append(route.request.post_data_json)
            data["result"] = {
                "question": "Why?",
                "hint": "为什么？",
                "note": "Good",
                "improved": "I agree.",
                "reply": "<img src=x onerror=alert(1)>",
                "meaning": "改善",
                "example": "I can improve.",
                "translation": "我能改进。",
            }
        elif path == "usage":
            data = usage
        route.fulfill(json=data)

    def act(k):
        page.locator("[data-act=" + k + "]").first.click()

    def go(k):
        page.locator("nav [data-go=" + k + "]").click()

    def ai(k):
        page.locator("[data-ai=" + k + "]").first.click()

    page.route("**/api/*", intercept)
    page.goto("http://localhost:3000/")
    page.click(".key")
    ai("word")
    assert not calls
    page.fill("#password", "dummy")
    page.click("form button")
    act("confirmAI")
    expect(page.locator("dialog")).to_contain_text("I can improve.")
    assert calls[0]["context"] == "AI can improve your workflow."
    act("collect")
    go("coach")
    for i in (1, 2):
        page.fill("#response", "yes")
        ai("chat")
        expect(page.locator("#followup")).to_contain_text(f"第 {i} 轮")
        assert page.locator("img").count() == 0
    assert calls[-1]["history"] == [dict(answer="yes", question="Why?")]
    assert page.evaluate("document.querySelector('main').scrollWidth<=innerWidth")
    page.fill("#response", "I agrees.")
    ai("correct")
    expect(page.locator("dialog")).to_contain_text("I agree.")
    act("close")
    expect(page.locator("#response")).to_have_value("I agrees.")
    go("read")
    ai("translate")
    expect(page.locator(".translated")).to_be_visible()
    act("close")
    go("me")
    expect(page.locator(".usage")).to_contain_text("今日调用")
    act("logout")
    go("coach")
    expect(page.locator("#followup")).to_have_count(0)
    assert not page.evaluate("sessionStorage.getItem('xiaoma-session')")
    assert not errors, errors
    b.close()
    print("Coach UI passed")
