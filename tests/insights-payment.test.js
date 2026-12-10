const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('account breakdown uses recorded accounts and amount-based percentages',()=>{
  const html=fs.readFileSync(require.resolve('../moneynest-app.html'),'utf8');
  const start=html.indexOf('  const pyC=Object.create(null);');
  const end=html.indexOf('  renderPaidByInsights(',start);
  assert(start>=0&&end>start);
  const elements={insightsPaymentTitle:{},paySp:{}};
  const accounts=[{id:'bank',name:'My bank',archived:false},{id:'cash',name:'Cash wallet',archived:false},{id:'custom',name:'Custom account',archived:false}];
  const context={histSF:'All',accounts,accountLabel:id=>accounts.find(account=>account.id===id)?.name||'Unknown account',purchaseList:[],expenseList:[{accountId:'bank',payMode:'UPI',amount:10000},{accountId:'cash',payMode:'Cash',amount:90000},{accountId:'bank',payMode:'Other',amount:10000}],incomeListFiltered:[{accountId:'bank',category:'Salary',amount:200000}],transferExpenseList:[],transferIncomeList:[],transferListFiltered:[],safeText:String,fmt:value=>String(value),document:{getElementById:id=>elements[id]}};
  vm.runInNewContext(`(()=>{${html.slice(start,end)}})()`,context);
  assert.match(elements.paySp.innerHTML,/Cash wallet[\s\S]*?82%[\s\S]*?90000/);
  assert.match(elements.paySp.innerHTML,/My bank[\s\S]*?18%[\s\S]*?20000/);
  assert.match(elements.paySp.innerHTML,/Custom account[\s\S]*?0%/);
  assert.doesNotMatch(elements.paySp.innerHTML,/>UPI</);
  context.histSF='Income';vm.runInNewContext(`(()=>{${html.slice(start,end)}})()`,context);
  assert.equal(elements.insightsPaymentTitle.textContent,'Income by Account');
  assert.match(elements.paySp.innerHTML,/My bank[\s\S]*?100%[\s\S]*?200000/);
});
