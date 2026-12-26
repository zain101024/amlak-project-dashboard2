'use strict';
const {readFileSync}=require('node:fs');
const {reconcile,budgets}=require('./core');
const [command,...paths]=process.argv.slice(2);
function read(path) {
  return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path));
}
try {
  if (command==='match' && paths.length===2) {
    console.log(JSON.stringify(reconcile(read(paths[0]),read(paths[1])),null,2));
  } else if (command==='budget' && paths.length===1) {
    console.log(JSON.stringify(budgets(read(paths[0])),null,2));
  } else {
    console.error('node cli.js match bank.csv books.csv\nnode cli.js budget projects.csv');
    process.exitCode=2;
  }
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}
