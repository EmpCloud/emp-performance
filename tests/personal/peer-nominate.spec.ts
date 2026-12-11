import { test, expect } from "@playwright/test";
import { mockShell } from "./fixtures";
const people=[{id:7,full_name:"Test Admin",email:"admin@example.test"},{id:8,full_name:"Alex Jones",email:"alex@example.test"},{id:9,full_name:"Sam Lee",email:"sam@example.test"}];
const cycle={id:"cycle-1",name:"Annual performance review",status:"active"};
test("nomination search preserves selection and submission retries safely",async({page})=>{
 await mockShell(page);let fail=true;let created=false;
 await page.route("**/api/v1/review-cycles**",route=>route.fulfill({json:{success:true,data:{data:[cycle],total:1,page:1,totalPages:1}}}));
 await page.route("**/api/v1/users**",route=>route.fulfill({json:{success:true,data:new URL(route.request().url()).searchParams.get("q")?people.filter(person=>person.id===9):people}}));
 await page.route("**/api/v1/peer-reviews/**",route=>{
  if(route.request().method()==="POST") {expect(route.request().postDataJSON()).toEqual({cycle_id:"cycle-1",employee_id:7,nominee_id:8});if(fail){fail=false;return route.fulfill({status:503,json:{success:false}});}created=true;return route.fulfill({json:{success:true,data:{}}});}
  return route.fulfill({json:{success:true,data:{data:created?[{id:"n-1",nominee_id:8,status:"pending",created_at:"2026-12-11T08:00:00Z"}]:[],page:1,total:created?1:0,totalPages:created?1:0}}});
 });
 await page.goto("/peer-reviews/nominate");await page.getByLabel("Review Cycle",{exact:false}).selectOption("cycle-1");await expect(page.getByLabel("Peer reviewer",{exact:false}).getByRole("option",{name:/Test Admin/})).toHaveCount(0);
 await page.getByLabel("Peer reviewer",{exact:false}).selectOption("8");await page.getByLabel("Find a colleague").fill("Sam");await page.getByRole("button",{name:"Search",exact:true}).click();await expect(page.getByLabel("Peer reviewer",{exact:false})).toHaveValue("8");
 await page.getByRole("button",{name:"Nominate Peer",exact:true}).click();await expect(page.getByRole("alert")).toContainText("Unable to submit");await expect(page.getByLabel("Peer reviewer",{exact:false})).toHaveValue("8");
 await page.getByRole("button",{name:"Nominate Peer",exact:true}).click();await expect(page.getByText("Peer nominated for review",{exact:true})).toBeVisible();await expect(page.getByLabel("Peer reviewer",{exact:false})).toHaveValue("");await expect(page.getByText("Pending",{exact:true})).toBeVisible();
 await page.screenshot({path:"test-results/nominate-desktop.png",fullPage:true});await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.classList.add("dark"));expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:"test-results/nominate-mobile-dark.png",fullPage:true});
});
test("cycle and colleague failures offer separate retries",async({page})=>{
 await mockShell(page);let cycleFail=true;let userFail=true;
 await page.route("**/api/v1/review-cycles**",route=>cycleFail?route.fulfill({status:503,json:{success:false}}):route.fulfill({json:{success:true,data:{data:[cycle],total:1,totalPages:1,page:1}}}));
 await page.route("**/api/v1/users**",route=>userFail?route.fulfill({status:503,json:{success:false}}):route.fulfill({json:{success:true,data:people}}));
 await page.goto("/peer-reviews/nominate");await expect(page.getByText("Unable to load review cycles.")).toBeVisible();await expect(page.getByText("Unable to load colleagues.")).toBeVisible();cycleFail=false;userFail=false;await page.getByRole("alert").filter({hasText:"Unable to load review cycles."}).getByRole("button").click();await page.getByRole("alert").filter({hasText:"Unable to load colleagues."}).getByRole("button").click();await expect(page.getByLabel("Review Cycle",{exact:false})).toBeEnabled();await expect(page.getByLabel("Peer reviewer",{exact:false})).toBeEnabled();
});
test("later review cycles and nomination pages stay accessible",async({page})=>{
 await mockShell(page);
 await page.route("**/api/v1/review-cycles**",route=>{const n=new URL(route.request().url()).searchParams.get("page");return route.fulfill({json:{success:true,data:{data:[{...cycle,id:n==="2"?"cycle-2":"cycle-1",name:n==="2"?"Later cycle":"Earlier cycle"}],total:101,totalPages:2,page:Number(n)}}});});
 await page.route("**/api/v1/users**",route=>route.fulfill({json:{success:true,data:people}}));
 await page.route("**/api/v1/peer-reviews/nominations**",route=>{const n=Number(new URL(route.request().url()).searchParams.get("page"));return route.fulfill({json:{success:true,data:{data:[{id:"n"+n,nominee_id:n===2?9:8,status:"approved",created_at:"2026-12-11T08:00:00Z"}],total:11,page:n,totalPages:2}}});});
 await page.goto("/peer-reviews/nominate");await page.getByLabel("Review Cycle",{exact:false}).selectOption("cycle-2");await expect(page.getByRole("list").getByText("Alex Jones")).toBeVisible();await page.getByRole("button",{name:"Next",exact:true}).click();await expect(page.getByRole("list").getByText("Sam Lee")).toBeVisible();
});
