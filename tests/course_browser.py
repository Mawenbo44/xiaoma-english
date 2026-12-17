"""Guided lesson including speech and optional recognition using test doubles."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

shots = Path(os.getenv("SHOTS", "../scratch/shots"))
shots.mkdir(exist_ok=True, parents=True)
with sync_playwright() as w:
    b = w.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    p = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    p.set_default_timeout(4000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.add_init_script("""
 window.said=[]
 Object.defineProperty(window,'speechSynthesis',{value:{speak(u){said.push(u);u.onstart()},cancel(){},getVoices(){return []}}})
 window.SpeechRecognition=class {start(){window.recognizing=this}abort(){window.aborted=true}}
 """)

    def shot(name):
        p.screenshot(path=shots / (name + ".png"))

    def click(q):
        p.locator(q).first.click()

    def next_step():
        click("[data-study=next]")

    def finish():
        p.evaluate("said.at(-1).onend()")

    def hear(text, rate):
        assert abs(p.evaluate("said.at(-1).rate") - rate) < 0.001
        assert p.evaluate("said.at(-1).text") == text

    p.goto("http://localhost:3000/")
    click('#example [data-quick="0.7"]')
    hear("AI can improve your workflow.", 0.7)
    click('#example [data-quick="0.5"]')
    hear("AI can improve your workflow.", 0.5)
    finish()
    click("#pron summary")
    click("[data-pron=start]")
    p.evaluate("recognizing.onerror({error:'not-allowed'})")
    expect(p.locator("#heardText")).to_contain_text("权限被拒绝")
    click("[data-pron=start]")
    p.evaluate(
        "recognizing.onresult({results:[[{transcript:'AI can move your workflow.'}]]})"
    )
    expect(p.locator("#heardText")).to_contain_text("听成 move")
    click('#heardText [data-quick="0.5"]')
    hear("improve", 0.5)
    finish()
    if os.getenv("LIVE_COACH") == "1":
        click("[data-ai=pronounce]")
        expect(p.locator("dialog")).to_contain_text("再读整句", timeout=45000)
        shot("tips")
        p.keyboard.press("Escape")
    click("[data-pron=start]")
    click("[data-act=next]")
    assert p.evaluate("window.aborted")
    click("[data-act=plan]")
    shot("agenda")
    click('dialog [data-plan="0"]')
    shot("warm")
    next_step()
    expect(p.locator("#guideHint")).to_contain_text("先听")
    click(".ear button")
    hear("workflow", 0.5)
    finish()
    click('[data-choice="0"]')
    click('[data-choice="1"]')
    next_step()
    expect(p.locator("h1")).to_have_text("读一条短帖")
    click('[data-choice="0"]')
    click("[data-check=reread]")
    next_step()
    click("[data-act=pause]")
    click("header [data-act=plan]")
    click("dialog .btn.full.blue")
    expect(p.locator("h1")).to_have_text("听力跟读")
    shot("shadow")
    click('[data-quick="1"]')
    finish()
    for i in ["I use it", "to check orders."]:
        click('[data-sound="' + i + '"]')
        finish()
    click("[data-check=readAloud]")
    next_step()
    p.fill("#response", "I use AI to reply to customers.")
    p.reload()
    expect(p.locator("#response")).to_have_value("I use AI to reply to customers.")
    next_step()
    click("[data-check=tip]")
    p.fill("[data-note=own]", "I check orders.")
    p.fill("[data-note=review]", "workflow")
    next_step()
    expect(p.locator("h1")).to_have_text("本课完成！")
    shot("finished")
    click("header [data-act=plan]")
    expect(p.locator("dialog")).to_contain_text("5 / 5 项")
    assert p.evaluate("""async () => {
 const {prepare} = await import('/course.js')
 const {state} = await import('/store.js')
 prepare('2099-01-01')
 return state.course.lesson===1 && !state.course.done.length
 }""")
    assert not errors, errors
    print("Guided lesson passed")
    b.close()
