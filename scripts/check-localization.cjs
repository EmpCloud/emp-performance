const fs = require('node:fs');
const path = require('node:path');
const {files, root, ts, inspect} = require('./audit-localization.cjs');
const i18next = require('../packages/client/node_modules/i18next');
const codes = ['en','es','de','fr','pt','hi','ja','zh','ar'];
const read = code => JSON.parse(fs.readFileSync(path.join(root,`locales/${code}.json`),'utf8'));
const flatten = (object, prefix='') => Object.fromEntries(Object.entries(object).flatMap(([key,value]) => {
 const name = prefix ? `${prefix}.${key}` : key;
 return value && typeof value === 'object' ? Object.entries(flatten(value,name)) : [[name,value]];
}));
const en = flatten(read('en'));
const manifest = JSON.parse(fs.readFileSync(path.join(root,'lib/module-ui-source.json'),'utf8'));
const tokens = value => (String(value).match(/{{[^{}]+}}/g)||[]).sort().join('|');
const errors = [];
for(const code of codes.slice(1)){
 const resource = flatten(read(code));
 for(const [key,source] of Object.entries(en)){
  if(typeof resource[key] !== 'string' || !resource[key].trim())errors.push(`${code}: missing ${key}`);
  else if(tokens(resource[key])!==tokens(source))errors.push(`${code}: interpolation mismatch ${key}`);
  if(key.endsWith('_other')&&en[key.slice(0,-6)+'_one']){
   const base=key.slice(0,-6);
   for(const category of new Intl.PluralRules(code).resolvedOptions().pluralCategories){
    if(typeof resource[base+'_'+category]!=='string')errors.push(`${code}: missing plural form ${base}_${category}`);
   }
  }
 }
 const engine=i18next.createInstance();
 engine.init({lng:code,fallbackLng:'en',initImmediate:false,showSupportNotice:false,resources:{en:{translation:read('en')},[code]:{translation:read(code)}}});
 for(const key of Object.keys(en).filter(key=>key.endsWith('_other')&&en[key.slice(0,-6)+'_one'])){
  for(const count of [0,1,2,3,11,100,1000000]){
   const result=engine.t(key.slice(0,-6),{count,returnDetails:true});
   if(result.usedLng!==code)errors.push(`${code}: English plural fallback for ${key}, count=${count}`);
  }
 }
}
const nativeNames = new Set(['EMP Performance','EMP Cloud','English','Español','Français','Deutsch','Português']);
for(const file of files(root).filter(name=>name.endsWith('.tsx'))){
 const {sf, items}=inspect(file);
 for(const item of items)if(['jsx','attribute'].includes(item.kind)&&!nativeNames.has(item.text))errors.push(`${item.file}:${item.line}: hardcoded text ${item.text}`);
 function visit(node){
  if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&['t','tr'].includes(node.expression.text)&&node.arguments[0]&&ts.isStringLiteral(node.arguments[0])){
   const value=node.arguments[0].text;
   if(node.expression.text==='tr'&&!manifest[value])errors.push(`${path.relative(root,file)}: unregistered static copy ${value}`);
   if(node.expression.text==='t'&&!en[value]&&!Object.keys(en).some(key=>key===value+'_one'||key===value+'_other'))errors.push(`${path.relative(root,file)}: unknown English resource ${value}`);
  }
  ts.forEachChild(node,visit);
 }
 visit(sf);
}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
else console.log(`Localization checks passed: ${Object.keys(en).length} source keys, ${codes.length} locales, all TSX pages scanned.`);
