"""Browser regressions with fake Chromium audio and no paid requests."""

import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as w:
    b = w.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    )
    c = b.new_context()
    a, p = c.new_page(), c.new_page()
    errors = []
    for t in [a, p]:
        t.on("pageerror", lambda e: errors.append(str(e)))
        t.set_default_timeout(4000)
        t.goto("http://localhost:3000")
        t.wait_for_selector("#example")
    p.click("[data-act=plan]")
    p.click('dialog [data-plan="3"]')
    p.fill("#response", "I use AI to check orders.")
    p.wait_for_timeout(200)
    a.click("nav [data-go=read]")
    expect(a.locator("#status button")).to_be_visible()
    a.click("#status button")
    expect(a.locator("#response")).to_have_value("I use AI to check orders.")
    a.close()
    p.click("[data-act=pause]")
    p.evaluate("()=>{window.SpeechRecognition=class{start(){}abort(){}}}")
    p.click("#pron summary")
    p.click("[data-act=record]")
    expect(p.locator("#note")).to_contain_text("录音中")
    expect(p.locator("[data-pron=start]")).to_be_disabled()
    p.wait_for_timeout(700)
    p.click("[data-act=record]")
    expect(p.locator("[data-act=listen]")).to_be_enabled()
    p.click("[data-pron=start]")
    expect(p.locator("#heardText")).to_contain_text("正在听")
    p.click("[data-pron=start]")
    expect(p.locator("[data-act=listen]")).to_be_enabled()
    p.click("[data-act=plan]")
    p.click('dialog [data-plan="0"]')
    p.wait_for_timeout(10100)
    elapsed = int(p.inner_text("#practiceClock").split(":")[1])
    assert 9 <= elapsed <= 11, elapsed
    p.click("[data-act=pause]")
    p.wait_for_timeout(1100)
    assert p.evaluate(
        "async()=> (await import('/store.js')).state.course.seconds[0]"
    ) in (elapsed, elapsed + 1)
    assert not errors, errors
    print("Conflict, audio and timer passed", elapsed)
    b.close()
