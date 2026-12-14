const fs=require('fs');
const path=require('path');
const ts=require('../packages/client/node_modules/typescript');
const root=path.resolve(__dirname,'../packages/client/src');
const attributes=new Set(['placeholder','title','aria-label','alt','label','description','hint','emptyMessage','message','linkLabel','heading','subtitle','confirmLabel','cancelLabel']);
const readable=value=>/[A-Za-z]{2}/.test(value)&&!/^[/@#]|^(?:https?:|[\w.-]+@)/.test(value)&&!/^\w+(?:[._-]\w+)+$/.test(value);
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(path.join(dir,x.name)):[path.join(dir,x.name)]);}
function hasAncestor(node,test,stop){for(let n=node.parent;n;n=n.parent){if(test(n))return true;if(stop?.(n))return false;}return false;}
function translated(node){return hasAncestor(node,n=>ts.isCallExpression(n)&&((ts.isIdentifier(n.expression)&&['t','tr'].includes(n.expression.text))||(ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='t')),n=>ts.isJsxExpression(n)||ts.isStatement(n));}
function component(node){for(let n=node.parent;n;n=n.parent){if(ts.isFunctionDeclaration(n)&&n.name&&/^[A-Z]/.test(n.name.text))return n;if(ts.isArrowFunction(n)&&ts.isVariableDeclaration(n.parent)&&/^[A-Z]/.test(n.parent.name.getText()))return n;}return null;}
function inspect(file){
 const source=fs.readFileSync(file,'utf8'),sf=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),items=[];
 function add(node,kind,text,extra={}){if(readable(text))items.push({file:path.relative(root,file).replaceAll('\\','/'),start:node.getStart(sf),end:node.end,kind,text,line:sf.getLineAndCharacterOfPosition(node.getStart(sf)).line+1,component:component(node)?.name?.text,...extra});}
 function visit(node){
  if(ts.isJsxText(node)){const raw=node.getText(sf),text=raw.replace(/\s+/g,' ').trim();if(text)add(node,'jsx',text,{raw,start:node.pos});}
  if(ts.isJsxAttribute(node)&&attributes.has(node.name.getText(sf))&&node.initializer&&ts.isStringLiteral(node.initializer))add(node.initializer,'attribute',node.initializer.text);
  if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)){
   const parent=node.parent;
   if(!translated(node)&&ts.isConditionalExpression(parent)&&(parent.whenTrue===node||parent.whenFalse===node)&&hasAncestor(node,n=>ts.isJsxExpression(n),n=>ts.isStatement(n))&&!hasAncestor(node,n=>ts.isJsxAttribute(n)&&!attributes.has(n.name.getText(sf))))add(node,'conditional',node.text);
   if(ts.isPropertyAssignment(parent)&&['label','title','description','message','confirmLabel','cancelLabel','emptyMessage'].includes(parent.name.getText(sf).replace(/['"]/g,''))&&!translated(node)&&component(node))add(node,'property',node.text);
   if(ts.isCallExpression(parent)&&ts.isPropertyAccessExpression(parent.expression)&&parent.expression.expression.getText(sf)==='toast'&&parent.arguments[0]===node)add(node,'toast',node.text);
  }
  ts.forEachChild(node,visit);
 }
 visit(sf);return {sf,source,items};
}
const audit=files(root).filter(f=>f.endsWith('.tsx')).flatMap(file=>inspect(file).items);
if(require.main===module){fs.writeFileSync(path.resolve(__dirname,'../localization-audit.json'),JSON.stringify(audit,null,2));const groups={};for(const x of audit)groups[x.file]=(groups[x.file]||0)+1;console.log(JSON.stringify({count:audit.length,files:groups},null,2));}
module.exports={inspect,files,root,ts,attributes,readable,component};
