"""Run against a local static preview. Uses Chromium fake microphone, mocked TTS."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

shots = Path(os.getenv('SHOTS','../scratch/shots'))
shots.mkdir(exist_ok=True, parents=True)
url = 'http://localhost:3000/'
mock = """
window.spoken=[]
Object.defineProperty(window,'speechSynthesis',{value:{
 speak(u){spoken.push(u);u.onstart()},cancel(){},getVoices(){return []}
}})
"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
        args=['--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    ctx=b.new_context(viewport={'width':390,'height':844},permissions=['microphone'],reduced_motion='reduce')
    errors=[]
    ctx.on('page',lambda tab:tab.on('pageerror',lambda e:errors.append(str(e))))
    ctx.add_init_script(mock)
    p=ctx.new_page()
    p.set_default_timeout(4000)
    def click(q):p.locator(q).first.click()
    def act(name):click('[data-act="'+name+'"]')
    def go(name):click('nav [data-go="'+name+'"]')
    def snap(name):
        p.wait_for_timeout(120)
        p.screenshot(path=shots/(name+'.png'))
    def load():
        p.goto(url)
        p.wait_for_selector('.nav button')
    load()
    expect(p.locator('.big')).to_have_text('Improve')
    snap('today')
    click('.big')
    assert p.evaluate('spoken.at(-1).text')=='Improve'
    click('.big')
    act('plan');click('[data-plan="1"]')
    expect(p.locator('h1')).to_have_text('读一条短帖')
    p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    assert p.title()=='小马学英语'
    for name,q in [('today','.play'),('today','#example [data-sound]'),('read','.box [data-sound]'),('coach','.msg [data-sound]')]:
        go(name)
        for rate in ['1','0.7','0.5']:
            click('[data-rate="'+rate+'"]')
            click(q)
            assert abs(p.evaluate('spoken.at(-1).rate')-float(rate))<1e-6
            assert p.evaluate('spoken.at(-1).text')==p.locator(q).first.get_attribute('data-sound')
            click(q)
    go('today')
    p.select_option('[data-set=n]','3')
    p.select_option('[data-set=gap]','4')
    click('.play');p.evaluate('spoken.at(-1).onend()')
    snap('loop')
    act('next')
    assert not p.locator('body').evaluate("e=>e.classList.contains('playing')")
    act('prev')
    click('.key');snap('card')
    click('dialog [data-sound]');act('collect')
    act('record')
    p.wait_for_selector('.record');p.wait_for_timeout(700);act('record')
    expect(p.locator('[data-act=listen]')).to_be_enabled()
    act('listen')
    expect(p.locator('#note')).to_contain_text('正在回听')
    act('next')
    expect(p.locator('[data-act=listen]')).to_be_disabled()
    p.evaluate("""()=>{window.saved=navigator.mediaDevices.getUserMedia;navigator.mediaDevices.getUserMedia=()=>new Promise(r=>window.release=r)}""")
    act('record');go('read')
    p.evaluate('window.release({getTracks:()=>[{stop:()=>window.released=true}]})')
    p.wait_for_function('window.released')
    go('today')
    p.evaluate("()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new Error('denied')}}")
    act('record')
    p.locator('#response').evaluate("e=>e.scrollIntoView({block:'center'})")
    expect(p.locator('#note')).to_contain_text('麦克风')
    p.wait_for_timeout(2400);snap('denied')
    p.fill('#response','Can you show me your workflow?')
    act('submit');act('close')
    go('me');expect(p.locator('.bigstat')).to_have_text('0 / 5')
    go('today');act('done');act('prev');act('done')
    go('me');expect(p.locator('.bigstat')).to_have_text('1 / 5')
    go('read')
    for raw in ['<img src=x onerror=alert(1)>','Good morning. How are you?']:
        act('import');p.fill('#source',raw);act('load')
        assert not p.locator('img').count()
    click('.box .list:nth-of-type(3) button[data-sound]')
    assert p.evaluate('spoken.at(-1).text')=='How are you?'
    click('.box button[data-sound]')
    assert p.evaluate('spoken.at(-1).text')==raw
    act('retell')
    expect(p.locator('.msg').first).to_contain_text(raw)
    p.fill('#response','My draft')
    p.reload()
    expect(p.locator('#response')).to_have_value('My draft')
    go('vocab');click('[data-filter="1"]');expect(p.locator('#results')).to_contain_text('Improve')
    go('today')
    p.close()
    p=ctx.new_page();load()
    expect(p.locator('.big')).to_have_text('It turns out')
    expect(p.locator('.tabs .on')).to_contain_text('0.5')
    print('M1-01/02/04/05/06/07 OK')
    for width in (320,390,430):
        p.set_viewport_size({'width':width,'height':812})
        for name in ['today','read','vocab','coach','me']:
            go(name)
            for zoom in [1,1.25]:
                p.evaluate("""zoom=>document.querySelectorAll('main *:not(svg,path)').forEach(e=>{
                e.dataset.size??=parseFloat(getComputedStyle(e).fontSize)
                e.style.fontSize=e.dataset.size*zoom+'px'})""",zoom)
                assert p.evaluate("document.querySelector('main').scrollWidth<=innerWidth"),(width,name,zoom)
                p.evaluate('scrollTo(0,document.body.scrollHeight)')
                assert p.evaluate("document.querySelector('#view').lastElementChild.getBoundingClientRect().bottom<=document.querySelector('.nav').getBoundingClientRect().top"),(width,name,zoom)
            assert p.evaluate("getComputedStyle(document.querySelector('nav .on svg')).animationName")=='none'
            p.reload();p.wait_for_selector('.nav button')
    print('M1-08 OK')
    go('today')
    p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    ctx.set_offline(True)
    p.reload()
    expect(p.locator('.big')).to_have_text('It turns out')
    click('.play');p.evaluate('spoken.at(-1).onerror()')
    expect(p.locator('.audioError')).to_be_visible()
    act('next');p.reload()
    expect(p.locator('.big')).to_have_text('Actually')
    assert p.evaluate("""async()=>{const m=await (await fetch('./app.webmanifest')).json();return m.name==='小马学英语'&& (await Promise.all(m.icons.map(async i=>(await createImageBitmap(await (await fetch(i.src)).blob())).width))).join()==='192,512'}""")
    assert not errors, errors
    go('me')
    p.evaluate('''localStorage.setItem('fluent-tape3',JSON.stringify({stars:['new word'],done:[0,1,2,3]}))''')
    p.reload()
    act('legacy');act('merge')
    expect(p.locator('.bigstat')).to_have_text('1 / 5')
    act('stars')
    expect(p.locator('#results')).to_contain_text('new word')
    assert p.evaluate("!!localStorage.getItem('fluent-tape3')")
    assert not errors,errors
    print('M1-09 and legacy import OK')
    b.close()
