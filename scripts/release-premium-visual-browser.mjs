/** Actual browser layouts using existing genuine local Auth sessions.
 * No remote site, account changes, tokens, traces, request dumps or production
 * data. Screenshots are allowlisted fictional pages in a dedicated directory.
 * A 640 CSS-pixel viewport is effective reflow coverage, NOT native zoom.
 */
import { mkdirSync } from "node:fs";
import { localUrl } from "./release-local-fixtures.mjs";

function rootFor(app,fixture){
  const root=process.env.RELEASE_LOCAL_RUNTIME;
  if(!/^\/(?:private\/)?tmp\/levytate-release-runtime\.[A-Za-z0-9]+$/.test(root??"")||
    fixture.synthetic!==true||fixture.environment!=="local"||!/^[-a-f0-9]{36}$/.test(fixture.run??"")||process.env.VERCEL_ENV||
    localUrl(app,"Visual app")!==app)throw Error("BLOCKED: disposable synthetic local browser required");
  const output=root+"/visual-evidence";
  mkdirSync(output,{recursive:true,mode:0o700});
  return output;
}
function approvedPage(page,app,path){
  const url=new URL(page.url());
  if(url.origin!==app||url.pathname!==path||url.searchParams.has("token_hash")||url.hash)throw Error("Visual capture requires a safe local page");
}
async function layout(page,width,height=900){
  await page.setViewportSize({width,height});
  await page.evaluate(async()=>{await document.fonts.load('400 14px "LevyTate Inter"');await document.fonts.ready;});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  return page.evaluate(()=>{
    const viewport=document.documentElement.clientWidth;
    return {viewport,scroll:document.documentElement.scrollWidth,fit:document.documentElement.scrollWidth<=viewport+1};
  });
}
async function capture(page,app,path,output,name,scrollToTop=true){
  approvedPage(page,app,path);
  if(!/^[a-z0-9-]+$/.test(name))throw Error("Invalid screenshot name");
  if(scrollToTop)await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await page.screenshot({path:output+"/"+name+".png",fullPage:false,animations:"disabled",caret:"hide"});
}
async function matrix({page,app,path,output,name,check,widths=[390,640,768,1280,1440]}){
  const findings=[];
  for(const width of widths){
    const size=await layout(page,width);
    if(width===390||width===1440)await capture(page,app,path,output,name+"-"+width);
    console.log("VISUAL "+name+" "+width+"px document "+size.scroll+"px "+(size.fit?"FIT":"OVERFLOW"));
    findings.push({width,fit:size.fit});
  }
  await page.setViewportSize({width:1280,height:900});
  check("Visual "+name+": no document overflow at "+widths.join("/")+" CSS px",findings.every(item=>item.fit));
}
// Failure-only layout evidence. Never inspect text, input values, names, IDs,
// links or HTML: selectors and numeric geometry are enough to locate overflow.
async function documentOverflowGeometry(page){
  return page.evaluate(()=>{
    const viewport=document.documentElement.clientWidth;
    const bounds=element=>{
      const rect=element.getBoundingClientRect();
      return Object.fromEntries(['left','right','top','bottom','width','height'].map(key=>[key,Math.round(rect[key]*100)/100]));
    };
    const describe=element=>{
      const style=getComputedStyle(element);
      return {
        tag:element.localName,
        class:element.getAttribute('class')?.slice(0,400)??'',
        testid:element.getAttribute('data-testid')?.slice(0,120)??null,
        rect:bounds(element),clientWidth:element.clientWidth,scrollWidth:element.scrollWidth,
        display:style.display,position:style.position,minWidth:style.minWidth,maxWidth:style.maxWidth,
        overflowX:style.overflowX,overflowY:style.overflowY,
        whiteSpace:style.whiteSpace,wordBreak:style.wordBreak,overflowWrap:style.overflowWrap,
      };
    };
    const isPainted=element=>{
      if(!element.getClientRects().length||element.closest('[hidden]'))return false;
      const style=getComputedStyle(element);
      if(style.visibility==='hidden'||style.visibility==='collapse')return false;
      for(let ancestor=element;ancestor;ancestor=ancestor.parentElement){
        const ancestorStyle=getComputedStyle(ancestor);
        if(ancestorStyle.display==='none'||ancestorStyle.contentVisibility==='hidden'||Number(ancestorStyle.opacity)===0)return false;
        if(ancestor===element||ancestor.localName!=='details'||ancestor.open)continue;
        const summary=Array.from(ancestor.children).find(child=>child.localName==='summary');
        if(!summary?.contains(element))return false;
      }
      return true;
    };
    const overflowing=[];
    for(const element of document.body.querySelectorAll('*')){
      if(!isPainted(element))continue;
      const rect=element.getBoundingClientRect();
      const outsideViewport=rect.left< -1||rect.right>viewport+1;
      const widerContents=element.clientWidth>0&&element.scrollWidth>element.clientWidth+1;
      if(!outsideViewport&&!widerContents)continue;
      let depth=0,containment=null;
      const parents=[];
      for(let ancestor=element.parentElement;ancestor;ancestor=ancestor.parentElement){
        depth++;
        if(parents.length<3)parents.push(describe(ancestor));
        const overflow=getComputedStyle(ancestor).overflowX;
        if(!containment&&['auto','scroll','hidden','clip'].includes(overflow))containment=describe(ancestor);
      }
      overflowing.push({
        ...describe(element),outsideViewport,widerContents,containment,parents,depth,
        excess:Math.max(0,-rect.left,rect.right-viewport),
      });
    }
    // Prioritise uncontained, physically over-wide descendants. Keep intentional
    // scroll/clipping ancestry in the report, rather than treating it as a pass.
    overflowing.sort((a,b)=>Number(Boolean(a.containment))-Number(Boolean(b.containment))||Number(b.outsideViewport)-Number(a.outsideViewport)||b.excess-a.excess||b.depth-a.depth);
    return {
      viewport,innerWidth:window.innerWidth,scrollX:window.scrollX,scrollY:window.scrollY,
      document:describe(document.documentElement),body:describe(document.body),
      totalCandidates:overflowing.length,
      offenders:overflowing.slice(0,24),
    };
  });
}
// A header can fit the document while its brand and controls still collide.
// Measure the primary row independently of optional status rows and menus.
async function headerGeometry(scope){
  return scope.evaluate(bar=>{
    const bounds=element=>{
      const rect=element.getBoundingClientRect();
      return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,width:rect.width,height:rect.height};
    };
    const rendered=element=>{
      if(!element.getClientRects().length||element.closest('[hidden],[role="menu"],[role="dialog"]'))return false;
      const style=getComputedStyle(element);
      if(style.visibility==='hidden'||style.visibility==='collapse')return false;
      for(let ancestor=element;ancestor;ancestor=ancestor.parentElement){
        const ancestorStyle=getComputedStyle(ancestor);
        if(ancestorStyle.display==='none'||ancestorStyle.contentVisibility==='hidden'||Number(ancestorStyle.opacity)===0)return false;
        if(ancestor===element||ancestor.localName!=='details'||ancestor.open)continue;
        const summary=Array.from(ancestor.children).find(child=>child.localName==='summary');
        if(!summary?.contains(element))return false;
      }
      const rect=element.getBoundingClientRect();
      return rect.width>0&&rect.height>0;
    };
    const elements=Array.from(bar.querySelectorAll('button,[aria-label="LevyTate"]')).filter(rendered);
    const frame=bounds(bar),surfaces=elements.map((element,index)=>({index,...bounds(element)}));
    const outside=surfaces.filter(rect=>rect.left<frame.left||rect.right>frame.right||rect.top<frame.top||rect.bottom>frame.bottom).map(rect=>rect.index);
    const overlaps=[];
    for(let first=0;first<surfaces.length;first++)for(let second=first+1;second<surfaces.length;second++){
      const a=surfaces[first],b=surfaces[second];
      const width=Math.min(a.right,b.right)-Math.max(a.left,b.left),height=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
      if(width>0&&height>0)overlaps.push({first,second,width,height});
    }
    return {
      frame,surfaces,outside,overlaps,
      brands:elements.filter(element=>element.matches('[aria-label="LevyTate"]')).length,
      buttons:elements.filter(element=>element.localName==='button').length,
    };
  });
}
// Check rendered geometry, not CSS class presence: a wrapped caption or a hint
// must not move one input away from the other controls on the same visual row.
async function fieldGeometry(scope){
  return scope.evaluate(root=>{
    let rows=0,controls=0,hiddenControls=0;
    const failures=[],diagnostics=[];
    const isRenderedControl=control=>{
      if(!control.getClientRects().length||control.closest('[hidden]'))return false;
      const style=getComputedStyle(control);
      if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse')return false;
      // Closed details may retain nonzero descendant layout boxes. Only its
      // direct summary is painted; aria-hidden alone is not a visual filter.
      for(let ancestor=control.parentElement;ancestor;ancestor=ancestor.parentElement){
        if(ancestor.localName!=='details'||ancestor.open)continue;
        const summary=Array.from(ancestor.children).find(child=>child.localName==='summary');
        if(!summary?.contains(control))return false;
      }
      return true;
    };
    for(const grid of root.querySelectorAll('.lt-form-grid')){
      const groups=new Map();
      for(const field of grid.querySelectorAll(':scope > .lt-form-field')){
        // Composite search, tags and checkbox fields align their styled outer
        // control. The native input inside is deliberately smaller/inset.
        const control=field.querySelector(':scope > .lt-field-control')
          ?? field.querySelector(':scope > input:not([type="checkbox"]):not([type="hidden"]),:scope > select,:scope > textarea,:scope > button');
        if(!control)continue;
        if(!isRenderedControl(control)){hiddenControls++;continue;}
        const box=field.getBoundingClientRect(),rect=control.getBoundingClientRect();
        if(!box.width||!rect.width)continue;
        const key=Math.round(box.top),row=groups.get(key)??[];
        row.push(rect.top);groups.set(key,row);controls++;
        if(rect.left<box.left-1||rect.right>box.right+1){
          failures.push('control outside field');
          diagnostics.push({kind:'bounds',control:control.tagName,closedDisclosure:Boolean(control.closest('details:not([open])')),field:{left:box.left,right:box.right,top:box.top,width:box.width},surface:{left:rect.left,right:rect.right,top:rect.top,width:rect.width}});
        }
      }
      for(const row of groups.values())if(row.length>1){rows++;if(Math.max(...row)-Math.min(...row)>1){failures.push('unaligned controls');diagnostics.push({kind:'alignment',tops:row});}}
    }
    return {rows,controls,hiddenControls,failures,diagnostics};
  });
}
export async function captureBlankLogin({app,page,manifest,check}){
  const output=rootFor(app,manifest);
  approvedPage(page,app,"/levytate/login");
  await page.getByRole("heading",{name:"Sign in to LevyTate",exact:true}).waitFor();
  const email=page.getByLabel("Work email",{exact:true});
  await email.waitFor({state:"visible"});
  check("Visual sign-in: blank email before any authentication",await email.inputValue()==="");
  await matrix({page,app,path:"/levytate/login",output,name:"sign-in",check,widths:[320,390,640,768,1280,1440]});
}
export async function captureProviderVisual({app,page,fixture,check}){
  const output=rootFor(app,fixture);
  approvedPage(page,app,"/levytate/provider/delivery");
  await page.getByTestId("provider-learner-workspace").getByRole("heading",{name:"Learners",exact:true,level:1}).waitFor();
  await matrix({page,app,path:"/levytate/provider/delivery",output,name:"provider-delivery",check});
  await page.setViewportSize({width:390,height:850});
}
export async function verifyPremiumVisual({app,manifest,contexts,check}){
  const output=rootFor(app,manifest);
  const lead=contexts.get("a:lead"),employee=contexts.get("a:employee"),manager=contexts.get("a:manager");
  if(lead?.user.role!=="Apprenticeship Lead"||employee?.user.role!=="Employee"||manager?.user.role!=="Line Manager")throw Error("BLOCKED: genuine three-role contexts required");
  for(const actor of [lead,employee,manager]){
    const response=await actor.context.request.get(app+"/api/levytate-workspace");
    const body=await response.json();
    check("Visual "+actor.user.role+": canonical fictional role and tenant",response.status()===200&&body.workspace?.meta?.userRole===actor.user.role&&body.workspace?.meta?.organisationId===actor.tenant.id);
  }
  const failures=[];
  async function run(name,task){try{await task();}catch(error){failures.push(name);console.log("VISUAL "+name+" FAILED "+(error?.name==="TimeoutError"?"timeout":"assertion"));}}
  async function open(actor,module,label,ready){
    const page=actor.page;
    await page.setViewportSize({width:1280,height:900});
    await page.goto(app+"/levytate/app?module="+encodeURIComponent(module));
    approvedPage(page,app,"/levytate/app");
    await page.getByTestId("levytate-app-shell").waitFor();
    await page.getByRole("heading",{name:label,exact:true,level:1}).waitFor();
    if(ready)await ready(page);
    // People includes account access loaded separately from its page heading.
    // Measure the completed layout, including long synthetic email addresses.
    if(module==="People")await page.getByRole("form",{name:"Prepare individual account",exact:true}).waitFor({state:"visible"});
    await page.evaluate(()=>document.fonts.ready);
    return page;
  }
  const screenList=[
    [lead,"Home","Home","employer-home"],
    [lead,"People","People","employer-people",page=>page.getByRole("heading",{name:"Employees",exact:true}).waitFor()],
    [lead,"Applications","Applications","employer-applications",page=>page.getByRole("heading",{name:"Applications",level:2,exact:true}).waitFor()],
    [lead,"Learners","Learners","employer-learners",async page=>{await page.getByRole("heading",{name:"Learners",level:2,exact:true}).waitFor();await page.getByText("Loading learner lifecycle records.",{exact:true}).waitFor({state:"hidden"});}],
    [lead,"Marketplace","Marketplace","employer-marketplace",page=>page.getByRole("heading",{name:"Find providers and apprenticeship programmes",exact:true}).waitFor()],
    [lead,"Insights","Overview","employer-insights",page=>page.getByTestId("employer-insights-overview").waitFor()],
    [lead,"Finance","Finance","employer-finance",page=>page.getByTestId("levy-funding-planner").waitFor()],
    [lead,"Copilot","Copilot","employer-copilot",page=>page.getByRole("heading",{name:"How can Copilot help?",exact:true}).waitFor()],
    [employee,"Home","Home","employee-home"],
    [employee,"My Application","My Application","employee-application"],
    [employee,"My Programme","My Apprenticeship","employee-apprenticeship"],
    [manager,"Home","Home","manager-home"],
    [manager,"My Team","My Team","manager-team"],
    [manager,"Approvals","Approvals","manager-approvals"],
  ];
  for(const [actor,module,label,name,ready] of screenList)await run(name,async()=>{
    const page=await open(actor,module,label,ready);
    await matrix({page,app,path:"/levytate/app",output,name,check});
  });

  await run("resumable employer setup on real browser layouts",async()=>{
    const page=await open(lead,"Home","Home");
    const wizard=page.getByTestId("blank-employer-home");
    await wizard.waitFor({timeout:12000});
    const steps=["organisation","priorities","managers","employees","providers","programmes"];
    for(const key of steps){
      await page.getByTestId("setup-step-"+key).click();
      const selected=page.locator('section[aria-labelledby="selected-setup-heading"]');
      await selected.waitFor({state:"visible"});
      for(const width of [390,1440]){
        const dimensions=await layout(page,width);
        check("Guided setup "+key+" "+width+"px: no horizontal overflow",dimensions.fit);
        await selected.scrollIntoViewIfNeeded();
        await capture(page,app,"/levytate/app",output,"setup-"+key+"-"+width,false);
      }
    }
    await page.getByTestId("setup-step-organisation").click();
    check("Guided setup: all six essential stages exist",await wizard.locator('nav[aria-label="Guided setup steps"] li').count()===6);
    check("Guided setup: optional data never enters mandatory progress",await wizard.getByRole("progressbar",{name:"Workspace setup"}).getAttribute("aria-valuemax")==="6");
    const sectionHelp=wizard.getByRole("button",{name:"Help: Organisation",exact:true});
    const sectionTooltip=sectionHelp.locator('xpath=following-sibling::*[@role="tooltip"]');
    check("Guided setup: step explanation visible even before opening help",
      await wizard.locator('section[aria-labelledby="selected-setup-heading"] p.mt-2').filter({hasText:"who manages the account"}).isVisible());
    await layout(page,1440);
    await sectionHelp.hover();
    check("Guided setup: tooltip visible on hover",await sectionTooltip.isVisible());
    await sectionHelp.focus();
    check("Guided setup: explanation available to keyboard focus",await sectionTooltip.isVisible());
    await layout(page,390);
    await sectionHelp.click();
    check("Guided setup: help toggle opens at mobile width",await sectionHelp.getAttribute("aria-expanded")==="true"&&await sectionTooltip.isVisible());
    check("Guided setup: help causes no mobile document overflow",(await layout(page,390)).fit);
    await sectionHelp.scrollIntoViewIfNeeded();
    await capture(page,app,"/levytate/app",output,"setup-contextual-help-390",false);
    await page.keyboard.press("Escape");
    check("Guided setup: Escape closes help",await sectionHelp.getAttribute("aria-expanded")==="false");
  });
  await run("typography, application row and KPI alignment",async()=>{
    const page=await open(lead,"Applications","Applications");
    await page.setViewportSize({width:1600,height:900});
    const table=page.getByTestId("applications-responsive-list");
    await table.waitFor();
    await page.evaluate(async()=>{await document.fonts.load('600 14px "LevyTate Inter"');await document.fonts.ready;});
    const geometry=await table.evaluate(el=>{
      const wordBreaks=[];
      const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      while(walk.nextNode()){
        const node=walk.currentNode;
        if(!node.parentElement||node.parentElement.getBoundingClientRect().width===0)continue;
        if(!node.parentElement.closest('[data-testid="application-owner"],[data-testid="application-stage"],time'))continue;
        for(const match of node.textContent.matchAll(/\S+/g)){
          const range=document.createRange();range.setStart(node,match.index);range.setEnd(node,match.index+match[0].length);
          const lines=new Set([...range.getClientRects()].map(r=>Math.round(r.top)));
          if(lines.size>1)wordBreaks.push(true);
        }
      }
      const row=el.querySelector('tbody tr');if(!row)return {wordBreaks:1,aligned:false,font:"",loaded:false};const cells=[...row.querySelectorAll('td')];
      return {wordBreaks:wordBreaks.length,aligned:Math.max(...cells.map(cell=>cell.getBoundingClientRect().top))-Math.min(...cells.map(cell=>cell.getBoundingClientRect().top))<2,font:getComputedStyle(cells[0]).fontFamily,loaded:[...document.fonts].some(f=>f.family.replace(/["']/g,"")==="LevyTate Inter"&&f.status==="loaded")};
    });
    check("Visual Applications: bundled Inter actually loaded",geometry.loaded&&geometry.font.includes("LevyTate Inter"));
    check("Visual Applications: owner, stage and date words do not split",geometry.wordBreaks===0&&geometry.aligned);
    await table.scrollIntoViewIfNeeded();await capture(page,app,"/levytate/app",output,"application-table-aligned-1600",false);
    const brief=await open(lead,"Insights","Overview",p=>p.getByTestId("insight-metric-rail").waitFor());
    for(const width of [768,1280,1440,1600]){
      await layout(brief,width);
      const rail=brief.getByTestId("insight-metric-rail");
      const aligned=await rail.evaluate(el=>{
        const groups=new Map();
        for(const card of el.querySelectorAll('[data-testid="insight-metric"]')){
          const top=Math.round(card.getBoundingClientRect().top);
          const values=['label','value','detail','evidence'].map(name=>card.querySelector('[data-testid="insight-metric-'+name+'"]').getBoundingClientRect().top);
          const row=groups.get(top)??[];row.push(values);groups.set(top,row);
        }
        return [...groups.values()].every(row=>[0,1,2,3].every(i=>Math.max(...row.map(v=>v[i]))-Math.min(...row.map(v=>v[i]))<=1));
      });
      check("Visual Insights: shared label/value/detail/evidence baselines at "+width+"px",aligned);
      if(width===1440||width===1600){await rail.scrollIntoViewIfNeeded();await capture(brief,app,"/levytate/app",output,"insight-kpis-aligned-"+width,false);}
    }
  });
  await run("employee record detail hierarchy",async()=>{
    const page=await open(lead,"People","People");
    for(const width of [390,1440]){
      await layout(page,width);
      await page.getByRole("button",{name:"Details",exact:true}).first().click();
      const detail=page.getByTestId("employee-record-detail");
      await detail.waitFor();
      check("Visual employee record: one Copilot action at "+width+"px",await detail.getByRole("button",{name:"Open Copilot",exact:true}).count()===1);
      await capture(page,app,"/levytate/app",output,"employee-record-"+width,false);
      await page.keyboard.press("Escape");await detail.waitFor({state:"hidden"});
    }
  });
  await run("mobile navigation and keyboard focus",async()=>{
    const page=await open(lead,"Home","Home");
    await layout(page,390,850);
    check("Visual mobile header: workspace identity remains in navigation instead of truncating", await page.getByTestId("workspace-header-name").isHidden());
    const trigger=page.getByRole("button",{name:"Open navigation",exact:true});
    await trigger.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("navigation",{name:"Mobile workspace navigation",exact:true}).waitFor();
    await capture(page,app,"/levytate/app",output,"employer-mobile-navigation-390");
    await page.keyboard.press("Escape");
    await page.getByRole("navigation",{name:"Mobile workspace navigation",exact:true}).waitFor({state:"hidden"});
    check("Visual mobile navigation: Escape closes and returns focus",await trigger.evaluate(el=>el===document.activeElement));
    await layout(page,1440);
    check("Visual desktop header: full workspace identity visible",await page.getByTestId("workspace-header-name").isVisible());
  });
  await run("employee editor cancel and focus",async()=>{
    const page=await open(lead,"People","People");
    await layout(page,390,850);
    await page.getByRole("button",{name:"Add employee",exact:true}).first().click();
    const dialog=page.getByRole("dialog",{name:"Add employee",exact:true});
    await dialog.waitFor();
    await dialog.getByLabel("Employee name",{exact:true}).fill("Fictional unsaved visual check");
    let collapsedControls=0;
    for(const width of [320,390,768,1280]){
      const size=await layout(page,width,850);
      const fields=await fieldGeometry(dialog);
      const header=await headerGeometry(page.getByTestId("workspace-primary-topbar"));
      const clearHeader=header.brands===1&&header.buttons>=2&&header.outside.length===0&&header.overlaps.length===0;
      collapsedControls=fields.controls;
      console.log('VISUAL People editor geometry '+JSON.stringify({state:'collapsed',width,...size,...fields}));
      const aligned=size.fit&&fields.controls>0&&fields.failures.length===0;
      if(!aligned){
        if(!size.fit)console.log('VISUAL People editor overflow '+JSON.stringify({state:'collapsed',width,...await documentOverflowGeometry(page)}));
        await capture(page,app,"/levytate/app",output,"employee-editor-collapsed-failure-"+width,false);
      }
      if(!clearHeader){
        console.log('VISUAL People header geometry '+JSON.stringify({width,...header}));
        if(aligned)await capture(page,app,"/levytate/app",output,"employee-editor-header-failure-"+width,false);
      }
      check("Visual People editor: bounded aligned controls at "+width+"px",aligned);
      check("Visual People header: brand and primary controls fit without overlap at "+width+"px",clearHeader);
    }
    const additional=dialog.getByText("Additional record details",{exact:true});
    await additional.click();
    await dialog.getByLabel("Employee number",{exact:true}).waitFor({state:"visible"});
    for(const width of [320,390,768,1280]){
      const size=await layout(page,width,850);
      const fields=await fieldGeometry(dialog);
      console.log('VISUAL People editor geometry '+JSON.stringify({state:'expanded',width,...size,...fields}));
      const aligned=size.fit&&fields.controls>collapsedControls&&fields.failures.length===0;
      if(!aligned){
        if(!size.fit)console.log('VISUAL People editor overflow '+JSON.stringify({state:'expanded',width,...await documentOverflowGeometry(page)}));
        await capture(page,app,"/levytate/app",output,"employee-editor-expanded-failure-"+width,false);
      }
      check("Visual People editor additional details: bounded aligned controls at "+width+"px",aligned);
    }
    await additional.click();
    await layout(page,390,850);
    await dialog.getByRole("heading",{name:"Add employee",exact:true}).scrollIntoViewIfNeeded();
    await capture(page,app,"/levytate/app",output,"employer-add-employee-390");
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    check("Visual People: keyboard dismisses unsaved editor",true);
  });
  await run("application search and cancel",async()=>{
    const page=await open(lead,"Applications","Applications");
    await layout(page,390,850);
    await page.getByRole("button",{name:"Create application",exact:true}).first().click();
    const dialog=page.getByRole("dialog",{name:"Create application",exact:true});
    await dialog.waitFor();
    await dialog.getByPlaceholder("Search programme, level or provider",{exact:true}).fill("unmatched-fictional-programme");
    await dialog.getByText("No matching programmes. Try another search.",{exact:true}).waitFor();
    await capture(page,app,"/levytate/app",output,"employer-application-editor-390");
    await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
    await dialog.waitFor({state:"hidden"});
    check("Visual Applications: unmatched search does not prevent cancel",true);
  });
  await run("finance editor and forecast interaction",async()=>{
    const page=await open(lead,"Finance","Finance",page=>page.getByTestId("levy-funding-planner").waitFor());
    for(const width of [320,390,768,1280,1440,1920]){
      const size=await layout(page,width);
      const fields=await fieldGeometry(page.getByTestId("levy-funding-planner"));
      const metrics=await page.getByTestId("finance-summary").evaluate(root=>{
        const groups=new Map();
        for(const card of root.children){
          const key=Math.round(card.getBoundingClientRect().top),row=groups.get(key)??[];
          row.push(['.lt-finance-metric-label','.lt-finance-number','.lt-finance-metric-copy'].map(selector=>card.querySelector(selector).getBoundingClientRect().top));
          groups.set(key,row);
        }
        return [...groups.values()].every(row=>[0,1,2].every(index=>Math.max(...row.map(item=>item[index]))-Math.min(...row.map(item=>item[index]))<=1));
      });
      check("Visual Finance: paired inputs and KPI baselines at "+width+"px",size.fit&&fields.controls>=2&&fields.failures.length===0&&metrics);
    }
    await layout(page,1280);
    await page.getByRole("button",{name:"Plan a cohort",exact:true}).click();
    const editor=page.getByTestId("cohort-editor");
    await editor.waitFor();
    const search=editor.getByPlaceholder("Search title, level or reference",{exact:true});
    await search.waitFor();
    await page.waitForFunction(()=>document.activeElement?.getAttribute("placeholder")==="Search title, level or reference");
    check("Visual Finance: cohort search receives focus",await search.evaluate(el=>el===document.activeElement));
    const programme=editor.getByRole("combobox",{name:"Apprenticeship programme",exact:true});
    console.log("VISUAL finance programme selector count",await programme.count());
    console.log("VISUAL finance step: awaiting a real approved standard in the selector");
    try {
      await programme.locator("option").nth(1).waitFor({state:"attached",timeout:12000});
    } catch {
      // This is an isolated fictional browser session; only status/counts are
      // recorded, never the response body, learner data or authentication.
      const response=await page.request.get(app+"/api/levytate-standards");
      let data=null;
      try {data=await response.json();}catch{}
      console.log("VISUAL finance catalogue diagnostic",JSON.stringify({
        httpStatus:response.status(),
        source:typeof data?.source==="string"?data.source:"unavailable",
        approvedCount:Number(data?.counts?.approvedForDelivery??0),
        responseCount:Array.isArray(data?.standards)?data.standards.length:0,
        accessibleSelectCount:await programme.count(),
        allEditorSelects:await editor.locator("select").count(),
        selectorCount:await programme.locator("option").count(),
      }));
      throw Error("Finance programme selector has no approved standard after catalogue load");
    }
    console.log("VISUAL finance step: approved programme option now available");
    const option=await programme.locator("option").nth(1).getAttribute("value");
    if(!option)throw Error("Synthetic standards unavailable");
    await programme.selectOption(option);
    console.log("VISUAL finance step: programme selected");
    await editor.getByLabel("Price per learner (£)",{exact:true}).fill("12000");
    // The local catalogue fixture has no confirmed band or duration; supply
    // explicit synthetic planning assumptions without claiming eligibility.
    console.log("VISUAL finance step: opening funding assumptions");
    await editor.getByText("Programme details & eligibility",{exact:true}).click();
    check("Visual Finance: funding is fixed to the apprenticeship levy",await editor.getByText("Apprenticeship levy",{exact:true}).isVisible());
    check("Visual Finance: no commercial/private budget selector remains",await editor.getByText("Private budget",{exact:true}).count()===0&&await editor.getByText("Funding route",{exact:true}).count()===0);
    await editor.getByLabel("Funding band (£)",{exact:true}).fill("12000");
    await editor.getByLabel("Training months",{exact:true}).fill("12");
    for(const width of [390,1280,1440]){
      await layout(page,width);
      const fields=await fieldGeometry(editor);
      check("Visual Finance cohort: wrapped field captions align at "+width+"px",fields.controls>=8&&fields.failures.length===0);
    }
    console.log("VISUAL finance step: funding assumptions entered");
    await editor.getByLabel("Learners",{exact:true}).fill("3");
    console.log("VISUAL finance valid draft input controls reached");
    await page.getByText("Live preview of unsaved cohort",{exact:true}).waitFor();
    await layout(page,1440);
    check("Visual Finance: floating Copilot does not cover cohort controls",await page.getByTestId("contextual-copilot-trigger").isHidden());
    check("Visual Finance: full Copilot remains accessible in the top bar",await page.getByRole("button",{name:"Open full Copilot workspace",exact:true}).isVisible());
    await editor.scrollIntoViewIfNeeded();
    await capture(page,app,"/levytate/app",output,"employer-finance-cohort-1440",false);
    await editor.getByRole("button",{name:"Add to plan",exact:true}).click();
    await editor.waitFor({state:"hidden"});
    const comparison=page.getByTestId("finance-scenario-comparison");
    await comparison.waitFor();
    await page.getByTestId("funding-pending-warning").waitFor();
    check("Visual Finance: synthetic test programme clearly excluded from levy forecast",await page.getByTestId("finance-excluded-cohorts").isVisible());
    const levyView=comparison.getByRole("button",{name:"Levy balance",exact:true});
    check("Visual Finance: excluded standard does not trigger private cash mode",await levyView.getAttribute("aria-pressed")==="true");
    const levyPaths=await Promise.all([
      comparison.getByTestId("forecast-baseline-line").getAttribute("points"),
      comparison.getByTestId("forecast-planned-line").getAttribute("points"),
    ]);
    check("Visual Finance: synthetic standard is not misrepresented as funded",levyPaths[0]===levyPaths[1]);
    const cashView=comparison.getByRole("button",{name:"Employer cash",exact:true});
    await cashView.click();
    await page.getByTestId("finance-forecast-chart-cash").waitFor();
    const cashPaths=await Promise.all([
      comparison.getByTestId("forecast-baseline-line").getAttribute("points"),
      comparison.getByTestId("forecast-planned-line").getAttribute("points"),
    ]);
    check("Visual Finance: synthetic standard is not charged as commercial training",cashPaths[0]===cashPaths[1]);
    await layout(page,390);
    check("Visual Finance: cash comparison reflows without horizontal overflow",(await layout(page,390)).fit);
    await comparison.scrollIntoViewIfNeeded();
    await capture(page,app,"/levytate/app",output,"employer-finance-cash-comparison-390",false);
    await layout(page,1440);
    await comparison.scrollIntoViewIfNeeded();
    await capture(page,app,"/levytate/app",output,"employer-finance-cash-comparison-1440",false);
    await page.getByRole("button",{name:"DAS history",exact:true}).click();
    check("Visual Finance: historical evidence remains available",await page.getByTestId("historical-das-evidence").evaluate(el=>el.open));
  });
  await run("contextual Copilot keyboard return",async()=>{
    const page=await open(lead,"People","People");
    await layout(page,1280);
    const launcher=page.getByRole("button",{name:"Open Copilot",exact:true});
    await launcher.focus();
    await page.keyboard.press("Enter");
    const drawer=page.locator("#levytate-persistent-copilot");
    await drawer.getByRole("heading",{name:"Copilot",exact:true}).waitFor();
    await capture(page,app,"/levytate/app",output,"employer-copilot-drawer-1280");
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>document.getElementById("levytate-persistent-copilot")?.getAttribute("aria-hidden")==="true");
    await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Open Copilot");
    check("Visual Copilot: Escape restores launcher focus",await launcher.evaluate(el=>el===document.activeElement));
  });
  console.log("VISUAL matrix: "+screenList.length+" screen targets, "+failures.length+" failed or blocked checks");
  check("Premium visual matrix and interaction checks complete",failures.length===0);
}
