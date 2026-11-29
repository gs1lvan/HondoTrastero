'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const root=path.join(__dirname,'..');

function setup(t){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{
  url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true
 });
 t.after(()=>dom.window.close());
 const win=dom.window,doc=win.document;
 win.scrollTo=()=>{};win.HTMLElement.prototype.scrollIntoView=()=>{};
 const source=fs.readFileSync(path.join(root,'app.js'),'utf8');
 const marker="if(!ready){show('setup',true);return}";
 assert.ok(source.includes(marker));
 win.eval(source.replace(marker,`window.qa={data,expandedSpaces,expandedSubspaces,render,openForm,
  mode:value=>{listMode=value},tab:value=>{tab=value},editing:()=>editing,
  initialize:()=>{user={id:'test-user'};listMode='teselas';tab='ubicaciones'}};${marker}`));
 const qa=win.qa;qa.initialize();
 qa.data.ubicaciones.push(...[
  ['home','Casa principal'],['beach','Playa'],['camper','Camper'],['store','Trastero principal'],['car','Maletero']
 ].map(([id,nombre])=>({id,nombre})));
 qa.data.cajas.push(
  {id:'chest',nombre:'Baúl',ubicacion_id:'home'},
  {id:'empty',nombre:'Banco',ubicacion_id:'home'},
  {id:'beach-box',nombre:'Armario',ubicacion_id:'beach'}
 );
 qa.data.objetos.push(
  {id:'torch',nombre:'Linterna',caja_id:'chest',ubicacion_id:null,cantidad:1},
  {id:'book',nombre:'Libro',caja_id:null,ubicacion_id:'home',cantidad:1},
  {id:'towel',nombre:'Toalla',caja_id:'beach-box',ubicacion_id:null,cantidad:1},
  {id:'map',nombre:'Mapa',caja_id:null,ubicacion_id:'camper',cantidad:1}
 );
 qa.render();
 const click=id=>{const node=doc.getElementById(id);assert.ok(node,id);node.click()};
 return {win,doc,qa,click};
}

test('cada desplegable ocupa su fila y señala la columna del espacio seleccionado',t=>{
 const {doc,click}=setup(t);
 assert.equal(doc.querySelectorAll('.space-tile').length,5);
 assert.equal(doc.querySelectorAll('.space-tile-row').length,3);
 assert.equal(doc.querySelectorAll('.space-tile-panel').length,0);
 click('spaceTileTogglebeach');
 let panel=doc.getElementById('spaceTilePanelbeach');
 assert.equal(panel.dataset.column,'1');
 assert.equal(panel.parentElement.querySelectorAll(':scope > .space-tile').length,2);
 assert.equal(panel, panel.parentElement.lastElementChild);
 assert.equal(doc.getElementById('spaceTileTogglebeach').getAttribute('aria-expanded'),'true');
 click('spaceTileTogglecamper');
 assert.equal(doc.querySelectorAll('.space-tile-panel').length,1);
 panel=doc.getElementById('spaceTilePanelcamper');assert.equal(panel.dataset.column,'0');
 assert.equal(panel.parentElement,doc.querySelectorAll('.space-tile-row')[1]);
 click('spaceTileTogglecar');
 panel=doc.getElementById('spaceTilePanelcar');assert.equal(panel.dataset.column,'0');
 assert.equal(panel.parentElement.querySelectorAll(':scope > .space-tile').length,1);
 panel.querySelector('.space-tile-close').click();
 assert.equal(doc.querySelectorAll('.space-tile-panel').length,0);
 assert.equal(doc.activeElement.id,'spaceTileTogglecar');
});

test('separar nombre, contenido y objetos conserva la edición y las fichas sin subespacio',t=>{
 const {doc,qa,click}=setup(t);
 assert.match(doc.querySelector('[data-space-id="home"] .space-tile-counts').textContent,/2 subespacios2 objetos/);
 doc.querySelector('[data-space-id="home"] .space-tile-name').click();
 assert.equal(qa.editing().type,'ubicaciones');assert.equal(doc.getElementById('fieldName').value,'Casa principal');
 click('spaceTileTogglehome');
 assert.equal(doc.querySelectorAll('.space-subspace-tile').length,3);
 doc.querySelector('[aria-label="Editar subespacio Baúl"]').click();
 assert.equal(qa.editing().type,'cajas');assert.equal(qa.editing().id,'chest');
 click('subspaceTileTogglechest');
 let objects=doc.getElementById('subspaceTilePanelchest');
 assert.equal(objects.dataset.column,'1');
 assert.equal(objects.querySelectorAll('.inventory-tile').length,1);
 objects.querySelector('.inventory-tile').click();assert.equal(qa.editing().id,'torch');
 click('subspaceTileTogglesin-subespacio:home');
 objects=doc.getElementById('subspaceTilePanelsin-subespacio:home');
 assert.equal(doc.querySelectorAll('.space-objects-panel').length,1);
 assert.match(objects.textContent,/Libro/);
 click('subspaceTileToggleempty');
 assert.match(doc.getElementById('subspaceTilePanelempty').textContent,/Sin objetos guardados/);
});

test('mover un espacio recalcula la posición de su panel y las opciones de los extremos',t=>{
 const {doc,win,click}=setup(t);
 click('spaceTileTogglehome');click('spaceTileMenuhome');
 let options=doc.getElementById('spaceTileMenuhome').parentElement;
 assert.equal(options.querySelector('[aria-label="Subir Casa principal"]').disabled,true);
 options.querySelector('[aria-label="Bajar Casa principal"]').click();
 assert.equal(doc.querySelector('.space-tile').dataset.spaceId,'beach');
 assert.equal(doc.getElementById('spaceTilePanelhome').dataset.column,'1');
 assert.equal(doc.activeElement.id,'spaceTileMenuhome');
 assert.match(win.localStorage.getItem('hondotrastero:orden-espacios:test-user'),/beach.*home/);
 click('spaceTileMenucar');
 options=doc.getElementById('spaceTileMenucar').parentElement;
 assert.equal(options.querySelector('[aria-label="Bajar Maletero"]').disabled,true);
 let prompted='';win.confirm=message=>{prompted=message;return false};
 options.querySelector('.space-tile-delete').click();assert.match(prompted,/Eliminar espacio «Maletero»/);
 assert.equal(doc.querySelectorAll('.space-tile').length,5);
});

test('los menús se cierran al pulsar fuera o Escape sin abrir la edición',async t=>{
 const {doc,win,qa,click}=setup(t);
 click('spaceTileMenuhome');assert.equal(doc.getElementById('spaceTileMenuhome').parentElement.open,true);
 doc.body.click();assert.equal(doc.getElementById('spaceTileMenuhome').parentElement.open,false);
 click('spaceTileMenuhome');
 doc.getElementById('spaceTileMenuhome').dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 assert.equal(doc.getElementById('spaceTileMenuhome').parentElement.open,false);
 assert.equal(doc.activeElement.id,'spaceTileMenuhome');assert.equal(qa.editing(),null);
 click('spaceTileMenuhome');await new Promise(resolve=>win.setTimeout(resolve,5));
 click('spaceTileMenubeach');await new Promise(resolve=>win.setTimeout(resolve,5));
 assert.equal(doc.querySelectorAll('.space-tile-menu[open]').length,1);
});

test('búsqueda y cambio de formato mantienen accesibles todos los espacios y objetos',t=>{
 const {doc,qa,click}=setup(t);
 click('spaceTileTogglebeach');
 doc.getElementById('search').value='Playa';qa.render();
 assert.equal(doc.querySelectorAll('.space-tile').length,1);
 assert.equal(doc.getElementById('spaceTilePanelbeach').dataset.column,'0');
 doc.getElementById('search').value='Inexistente';qa.render();
 assert.equal(doc.querySelectorAll('.space-tile').length,0);
 assert.equal(doc.getElementById('empty').classList.contains('d-none'),false);
 doc.getElementById('search').value='';
 for(const mode of ['ampliado','reducido']){
  qa.mode(mode);qa.render();assert.equal(doc.querySelectorAll('.space-record').length,5);
  assert.equal(doc.querySelectorAll('.space-tile').length,0);
  assert.equal(doc.getElementById('appView').classList.contains('listing-space-tiles'),false);
 }
 qa.mode('teselas');qa.tab('objetos');qa.render();
 assert.equal(doc.getElementById('records').classList.contains('records-tiles'),true);
 assert.equal(doc.querySelectorAll('#records > .inventory-tile').length,4);
 qa.tab('cajas');qa.render();assert.equal(doc.querySelectorAll('.subspace-record').length,3);
});
