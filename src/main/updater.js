'use strict';
/**
 * Atualização automática pelas Releases do GitHub.
 *
 * 1. Consulta a última Release (ao abrir e a cada 6 horas).
 * 2. Baixa o .zip do Windows em segundo plano e confere o SHA-256 publicado pelo GitHub.
 * 3. Extrai numa pasta de preparo dentro de "Orbita Data\updates".
 * 4. Instala quando o usuário pede (reinicia na hora) ou na próxima vez que o Orbita abrir,
 *    antes da janela aparecer. Um script espera o Orbita fechar, copia os arquivos novos por
 *    cima e abre de novo. As pastas de dados (Orbita Data, Musicas, Temas, Recomps,
 *    Emuladores, ROMs) não fazem parte do .zip e nunca são tocadas.
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const http = require('./util/http');

const CHECK_EVERY = 6 * 3600 * 1000;

function cmpVersion(a, b) {
  const pa = String(a).replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

class Updater extends EventEmitter {
  constructor({ app, store, repo, log }) {
    super();
    this.app = app;
    this.store = store;
    this.repo = repo;
    this.log = log || (() => {});
    this.dir = path.join(app.getPath('userData'), 'updates');
    this.appDir = path.dirname(process.execPath);
    this.state = { status: 'idle', current: app.getVersion(), latest: null, notes: '', url: '', progress: 0, error: '' };
    this.timer = null;
    this.busy = false;
  }

  cfg() { return ((this.store.getSettings().general || {}).updates || {}); }
  /** ask = pergunta antes (padrão) · auto = baixa e instala sozinho · off = não procura */
  mode() { const m = this.cfg().mode || 'ask'; return m === 'notify' ? 'ask' : m; }

  set(patch) {
    Object.assign(this.state, patch);
    this.emit('status', Object.assign({}, this.state, { canSelfUpdate: this.canSelfUpdate().ok }));
  }

  status() { return Object.assign({}, this.state, { canSelfUpdate: this.canSelfUpdate().ok, reason: this.canSelfUpdate().reason, mode: this.mode() }); }

  /** Dá para trocar os arquivos sozinho? Precisa ser o .exe empacotado, no Windows, numa pasta gravável. */
  canSelfUpdate() {
    if (this._can && Date.now() - this._can.at < 60000) return this._can.v;
    const v = this._canCheck();
    this._can = { at: Date.now(), v };
    return v;
  }

  _canCheck() {
    if (!this.app.isPackaged) return { ok: false, reason: 'Versão de desenvolvimento' };
    if (process.platform !== 'win32') return { ok: false, reason: 'Só no Windows' };
    try {
      const probe = path.join(this.appDir, '.orbita-write-test');
      fs.writeFileSync(probe, 'ok'); fs.unlinkSync(probe);
    } catch (_) { return { ok: false, reason: 'A pasta do Orbita não permite gravação (ex.: Arquivos de Programas)' }; }
    return { ok: true };
  }

  /** Botão "Atualizar agora": baixa se precisar, instala e devolve true quando o app deve fechar. */
  async updateNow() {
    if (this.state.status !== 'ready') {
      if (!this.pending) await this.check(true);
      if (this.state.status !== 'ready') {
        if (!this.pending) return false;
        if (!this.canSelfUpdate().ok) return false;
        this.busy = true;
        try { await this.download(this.pending.asset, this.pending.info); } catch (e) { this.set({ status: 'error', error: String((e && e.message) || e) }); return false; } finally { this.busy = false; }
      }
    }
    return this.apply(true);
  }

  /** Idioma da janelinha de instalação (mesmo critério da interface). */
  lang() {
    const l = ((this.store.getSettings().general || {}).language) || 'auto';
    if (l !== 'auto') return l === 'en' ? 'en' : 'pt';
    return /^pt/i.test(this.app.getLocale ? this.app.getLocale() : '') ? 'pt' : 'en';
  }

  readyFile() { return path.join(this.dir, 'ready.json'); }
  readReady() { try { return JSON.parse(fs.readFileSync(this.readyFile(), 'utf8')); } catch (_) { return null; } }

  start() {
    // Uma atualização pronta é sinalizada logo; a checagem de rede espera o launcher abrir
    const r = this.readReady();
    if (r && cmpVersion(r.version, this.state.current) > 0) setTimeout(() => this.set({ status: 'ready', latest: r.version, notes: r.notes || '', url: r.url || '', skipped: this.cfg().skip === r.version }), 4000);
    else if (r) this.cleanup();
    setTimeout(() => this.check(false), 15000);
    this.timer = setInterval(() => this.check(false), CHECK_EVERY);
  }

  async check(manual) {
    if (this.busy) return this.status();
    if (!manual && this.mode() === 'off') return this.status();
    if (this.state.status === 'ready' && !manual) return this.status();
    this.busy = true;
    try {
      this.set({ status: 'checking', error: '' });
      const rel = await http.json(`https://api.github.com/repos/${this.repo}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, timeout: 20000 });
      const latest = String(rel.tag_name || '').replace(/^v/i, '');
      const asset = (rel.assets || []).find((a) => /win64\.zip$/i.test(a.name)) || (rel.assets || []).find((a) => /\.zip$/i.test(a.name));
      if (!latest || cmpVersion(latest, this.state.current) <= 0) {
        this.set({ status: 'uptodate', latest: latest || this.state.current });
        this.log(`Atualização: nenhuma versão nova (atual ${this.state.current}, GitHub ${latest || '?'})`);
        return this.status();
      }
      const info = { latest, notes: String(rel.body || ''), url: rel.html_url || `https://github.com/${this.repo}/releases` };
      // Release recém-publicada: o .zip ainda está sendo gerado pela automação. Não pergunta nada; confere de novo em 10 min.
      if (!asset) { this.set(Object.assign({ status: 'waiting' }, info)); setTimeout(() => this.check(false), 10 * 60000); return this.status(); }
      this.pending = { asset, info };
      const skipped = !manual && this.cfg().skip === latest;
      const ready = this.readReady();
      if (ready && ready.version === latest) { this.set(Object.assign({ status: 'ready', skipped }, info)); return this.status(); }
      // Só baixa sozinho no modo automático; no modo "perguntar" espera o usuário escolher
      if (!this.canSelfUpdate().ok || this.mode() !== 'auto') { this.set(Object.assign({ status: 'available', skipped }, info)); return this.status(); }
      await this.download(asset, info);
    } catch (e) {
      const msg = e && e.status === 403 ? 'Limite de consultas ao GitHub atingido; tento de novo mais tarde.' : (e && e.status === 404 ? 'Nenhuma versão publicada ainda.' : String((e && e.message) || e));
      this.set({ status: 'error', error: msg });
      this.log('Atualização: erro ao verificar: ' + msg);
    } finally {
      this.busy = false;
    }
    return this.status();
  }

  async download(asset, info) {
    const { download, extract } = require('./recompstore');
    fs.mkdirSync(this.dir, { recursive: true });
    this.cleanup(true);
    const zip = path.join(this.dir, asset.name);
    const stage = path.join(this.dir, 'staging-' + info.latest);
    this.set(Object.assign({ status: 'downloading', progress: 0 }, info));
    this.log(`Atualização: baixando ${asset.name} (${Math.round((asset.size || 0) / 1048576)} MB)`);
    const sha = await download(asset.browser_download_url, zip, (loaded, total) => this.set({ progress: total ? loaded / total : 0 }), {});
    const expected = asset.digest && /^sha256:/i.test(asset.digest) ? asset.digest.slice(7).toLowerCase() : null;
    if (expected && expected !== sha) { try { fs.unlinkSync(zip); } catch (_) { /* ignora */ } throw new Error('O arquivo baixado não confere com o publicado no GitHub (SHA-256 diferente). Tento de novo depois.'); }
    if (!expected && asset.size && fs.statSync(zip).size !== asset.size) throw new Error('Download incompleto. Tento de novo depois.');
    this.set({ status: 'extracting' });
    fs.rmSync(stage, { recursive: true, force: true });
    await extract(zip, stage);
    // O .zip pode ter os arquivos na raiz ou dentro de uma pasta
    let root = stage;
    if (!fs.existsSync(path.join(root, 'Orbita.exe'))) {
      const sub = fs.readdirSync(stage, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(stage, d.name)).find((d) => fs.existsSync(path.join(d, 'Orbita.exe')));
      if (!sub) throw new Error('O pacote baixado não tem o Orbita.exe.');
      root = sub;
    }
    try { fs.unlinkSync(zip); } catch (_) { /* ignora */ }
    fs.writeFileSync(this.readyFile(), JSON.stringify({ version: info.latest, dir: root, stage, notes: info.notes, url: info.url, sha, attempts: 0 }));
    this.set({ status: 'ready', progress: 1 });
    this.log(`Atualização: versão ${info.latest} pronta para instalar (${expected ? 'SHA-256 conferido' : 'tamanho conferido'})`);
  }

  /** Apaga pacotes antigos. keepNothing=true limpa tudo antes de um download novo. */
  cleanup(keepNothing) {
    try {
      if (!fs.existsSync(this.dir)) return;
      for (const n of fs.readdirSync(this.dir)) {
        if (/^(staging-|.*\.zip$|ready\.json$)/i.test(n) && (keepNothing || n !== 'update.log')) fs.rmSync(path.join(this.dir, n), { recursive: true, force: true });
      }
    } catch (_) { /* ignora */ }
  }

  /**
   * Se houver atualização pronta, inicia o instalador e devolve true (o app deve fechar já).
   * relaunch: abre o Orbita de novo no fim.
   */
  apply(relaunch = true, { auto = false } = {}) {
    const r = this.readReady();
    if (!r || !fs.existsSync(path.join(r.dir, 'Orbita.exe'))) return false;
    // Na abertura, só tenta instalar sozinho duas vezes; depois disso espera o usuário pedir
    if (auto && (r.attempts || 0) >= 2) { this.set({ status: 'error', error: 'A instalação automática falhou duas vezes. Veja o registro em Orbita Data\\updates\\update.log ou tente "Instalar agora".' }); return false; }
    if (cmpVersion(r.version, this.state.current) <= 0) { this.cleanup(true); return false; }
    if (!this.canSelfUpdate().ok) return false;
    // Trava contra duas instalações ao mesmo tempo (ex.: dois cliques no Orbita)
    const lock = path.join(this.dir, 'applying.lock');
    try {
      const st = fs.statSync(lock);
      if (Date.now() - st.mtimeMs < 120000) return true;
    } catch (_) { /* sem trava */ }
    fs.writeFileSync(lock, String(Date.now()));
    r.attempts = (r.attempts || 0) + 1;
    fs.writeFileSync(this.readyFile(), JSON.stringify(r));
    const ps1 = path.join(this.dir, 'instalar-atualizacao.ps1');
    fs.writeFileSync(ps1, '﻿' + SCRIPT, 'utf8');
    const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1,
      '-ProcId', String(process.pid), '-Src', r.dir, '-Dst', this.appDir, '-Exe', process.execPath,
      '-Relaunch', relaunch ? '1' : '0', '-Version', r.version, '-Log', path.join(this.dir, 'update.log'),
      '-Ready', this.readyFile(), '-Lock', lock, '-Stage', r.stage || r.dir, '-Lang', this.lang()];
    this.log(`Atualização: instalando ${r.version} (o Orbita vai fechar${relaunch ? ' e abrir de novo' : ''})`);
    spawn('powershell.exe', args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    return true;
  }
}

/** Script do instalador (PowerShell). Mostra uma janelinha "Atualizando…" enquanto copia. */
const SCRIPT = String.raw`param([int]$ProcId, [string]$Src, [string]$Dst, [string]$Exe, [string]$Relaunch, [string]$Version, [string]$Log, [string]$Ready, [string]$Lock, [string]$Stage, [string]$Lang = 'pt')
$ErrorActionPreference = 'Continue'
function Write-Log($m) { "[$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')] $m" | Out-File -FilePath $Log -Append -Encoding utf8 }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Orbita'; $form.FormBorderStyle = 'None'; $form.StartPosition = 'CenterScreen'
$form.Size = New-Object System.Drawing.Size(460, 120); $form.BackColor = [System.Drawing.Color]::FromArgb(11, 13, 26); $form.TopMost = $true; $form.ShowInTaskbar = $true
$label = New-Object System.Windows.Forms.Label
if ($Lang -eq 'en') { $label.Text = "Updating Orbita to version $Version..." + [Environment]::NewLine + 'Your games and settings are kept.' }
else { $label.Text = "Atualizando o Orbita para a versão $Version..." + [Environment]::NewLine + 'Seus jogos e configurações são mantidos.' }
$label.ForeColor = [System.Drawing.Color]::FromArgb(244, 245, 251); $label.Font = New-Object System.Drawing.Font('Segoe UI', 11)
$label.Dock = 'Fill'; $label.TextAlign = 'MiddleCenter'
$form.Controls.Add($label); $form.Show(); [System.Windows.Forms.Application]::DoEvents()
Write-Log "Instalando $Version em $Dst"
try { Wait-Process -Id $ProcId -Timeout 60 -ErrorAction SilentlyContinue } catch {}
# Espera os processos auxiliares do Orbita (GPU, renderizador) liberarem os arquivos
for ($i = 0; $i -lt 40; $i++) {
  $busy = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Dst, [StringComparison]::OrdinalIgnoreCase) -and $_.ProcessName -eq 'Orbita' }
  if (-not $busy) { break }
  Start-Sleep -Milliseconds 250; [System.Windows.Forms.Application]::DoEvents()
}
$ok = $true
foreach ($d in @('resources', 'locales')) {
  if (Test-Path (Join-Path $Src $d)) {
    robocopy (Join-Path $Src $d) (Join-Path $Dst $d) /MIR /R:10 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { $ok = $false; Write-Log "Falha ao copiar $d (robocopy $LASTEXITCODE)" }
  }
  [System.Windows.Forms.Application]::DoEvents()
}
robocopy $Src $Dst /E /XD resources locales /R:10 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { $ok = $false; Write-Log "Falha ao copiar os arquivos (robocopy $LASTEXITCODE)" }
if ($ok) {
  Write-Log "Versão $Version instalada"
  Remove-Item -LiteralPath $Ready -Force -ErrorAction SilentlyContinue
  # Só apaga a pasta de preparo desta versão (nunca a pasta do Orbita nem a de dados)
  if ((Split-Path $Stage -Leaf) -like 'staging-*') { Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue }
} else {
  Write-Log 'A atualização não terminou; o Orbita tenta de novo na próxima abertura.'
}
Remove-Item -LiteralPath $Lock -Force -ErrorAction SilentlyContinue
$form.Close()
if ($Relaunch -eq '1' -or -not $ok) { Start-Process -FilePath $Exe -WorkingDirectory $Dst }
`;

module.exports = { Updater, cmpVersion };
