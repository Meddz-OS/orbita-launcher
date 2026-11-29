// Coloca o ícone e as informações de versão do Orbita no .exe gerado pelo electron-packager.
// Usa o resedit (JavaScript puro), então funciona também ao empacotar no Linux, sem Wine.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ResEdit from 'resedit';
import * as PELibrary from 'pe-library';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const exePath = process.argv[2] || path.join(root, 'dist', `${pkg.productName}-win32-x64`, `${pkg.productName}.exe`);
const icoPath = path.join(root, 'assets', 'icon.ico');

const exe = PELibrary.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
const res = PELibrary.NtExecutableResource.from(exe);

const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const target = groups[0] || { id: 1, lang: 1033 };
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, target.id, target.lang, iconFile.icons.map((i) => i.data));

const [major, minor, patch] = pkg.version.split('.').map((n) => parseInt(n, 10) || 0);
const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0] || ResEdit.Resource.VersionInfo.createEmpty();
const lang = { lang: 1033, codepage: 1200 };
vi.setStringValues(lang, {
  ProductName: pkg.productName,
  FileDescription: `${pkg.productName} — launcher de jogos`,
  CompanyName: 'MEDDZ',
  InternalName: pkg.productName,
  OriginalFilename: `${pkg.productName}.exe`,
  LegalCopyright: '© 2026 MEDDZ — Licença MIT',
  ProductVersion: pkg.version,
  FileVersion: pkg.version
});
vi.setFileVersion(major, minor, patch, 0, 1033);
vi.setProductVersion(major, minor, patch, 0, 1033);
vi.outputToResourceEntries(res.entries);

res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log(`Ícone e versão aplicados em ${exePath}`);
