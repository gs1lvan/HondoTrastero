'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
function config(){
 const sandbox={window:{}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'config.js'),'utf8'),sandbox);
 return sandbox.window.HONDO_CONFIG;
}
test('la configuración usa HTTPS del NAS y únicamente una clave pública',()=>{
 const settings=config();
 assert.equal(settings.supabaseUrl,'https://debian.tail8a6219.ts.net:8443');
 assert.match(settings.supabaseAnonKey,/^sb_publishable_/);
 assert.deepEqual(Array.from(settings.legacyBackupProjects),['https://zdohjcvmhluhalwbrphn.supabase.co']);
});
test('la sesión de HondoTrastero tiene una clave propia aunque comparta servidor con HondaDespensa',()=>{
 const settings=config(),stop=new Error('configuración capturada');
 let captured;
 const sandbox={window:{HONDO_CONFIG:settings,supabase:{createClient(url,key,options){
  captured={url,key,options};throw stop;
 }}},document:{getElementById(){return null}}};
 assert.throws(()=>vm.runInNewContext(fs.readFileSync(path.join(root,'app.js'),'utf8'),sandbox),error=>error===stop);
 assert.equal(captured.url,settings.supabaseUrl);
 assert.equal(captured.key,settings.supabaseAnonKey);
 assert.match(captured.options.auth.storageKey,/^hondotrastero-/);
 assert.notEqual(captured.options.auth.storageKey,'sb-debian-auth-token');
});
test('la página solicita las nuevas versiones de configuración y copias',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 for(const file of ['config.js','app.js','backup.js','backup-ui.js']){
  assert.ok(html.includes(file+'?v=nas-20261130'),file);
 }
});
