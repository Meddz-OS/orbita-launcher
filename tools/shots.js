// Ferramenta de desenvolvimento: tira screenshots de cada tema no modo demo
const fs = require('fs');
const path = require('path');
module.exports = function (win, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const js = (code) => win.webContents.executeJavaScript(code);
  win.webContents.on('console-message', (e) => { const m = e.message || e; if (/error|Error/.test(String(m))) console.log('[renderer]', m); });
  win.webContents.once('did-finish-load', async () => {
    await wait(2500);
    const steps = (process.env.SHOTS || 'series').split(process.env.SHOTS && process.env.SHOTS.includes('§') ? '§' : ',');
    let n = 0;
    for (const step of steps) {
      n++;
      if (['series','aurora','spotlight','coast','shelves','wheel','coverflow','lumen','crt','grid','cinema'].includes(step)) {
        await js(`window.api.settings.set({appearance:{theme:'${step}'}}).then(s=>{window.__app && (window.__s=s)})`);
        await js(`(async()=>{const st=await import('./js/state.js'); st.state.settings=window.__s; window.__app.applyAppearance(); window.__app.render();})()`);
        await wait(1200);
        await js(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))`); await wait(700);
      } else if (step.startsWith('log:')) {
        const r = await js(`(async()=>{${step.slice(4)}})()`).catch(e=>'ERR '+e.message); console.log('LOG', r); continue;
      } else {
        await js(`(async()=>{${step}})()`).catch(e=>console.log('step err',e.message)); await wait(1500);
      }
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(outDir, String(n).padStart(2, '0') + '_' + step.replace(/[^a-z0-9]+/gi, '_').slice(0, 30) + '.png'), img.toPNG());
      console.log('shot', step);
    }
    require('electron').app.quit();
  });
};
