import { test, expect } from "@playwright/test";
import { mockShell } from "./fixtures";
const item = {id:"post-1",from_user_id:7,from_user_name:"Test Admin",to_user_id:8,to_user_name:"Alex Jones",type:"kudos",message:"Thanks for the launch support",tags:'["teamwork"]',is_anonymous:false,created_at:"2026-12-09T10:00:00Z",can_manage:true};
test("wall edits retain drafts on failure and delete requires confirmation",async({page})=>{
 await mockShell(page);let post={...item};let deleted=false;let failSave=true;let failDelete=true;
 await page.route("**/api/v1/feedback/**",async route=>{
  const method=route.request().method();
  if(method==="PUT") { if(failSave){failSave=false;return route.fulfill({status:503,json:{success:false}});} expect(route.request().postDataJSON()).toEqual({message:"Updated recognition"});post.message="Updated recognition";return route.fulfill({json:{success:true,data:post}}); }
  if(method==="DELETE") {if(failDelete){failDelete=false;return route.fulfill({status:503,json:{success:false}});}deleted=true;return route.fulfill({json:{success:true,data:{deleted:true}}});}
  return route.fulfill({json:{success:true,data:{data:deleted?[]:[post],total:deleted?0:1,page:1,perPage:12,totalPages:deleted?0:1}}});
 });
 await page.goto("/feedback/wall");await page.getByRole("button",{name:"Edit recognition for Alex Jones"}).click();
 await page.getByLabel("Message",{exact:true}).fill("Updated recognition");await page.getByRole("button",{name:"Save changes"}).click();
 await expect(page.getByRole("alert")).toContainText("Unable to save");await expect(page.getByLabel("Message",{exact:true})).toHaveValue("Updated recognition");
 await page.getByRole("button",{name:"Save changes"}).click();await expect(page.getByText("Updated recognition",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Delete recognition for Alex Jones"}).click();await page.getByRole("button",{name:"Cancel",exact:true}).click();expect(deleted).toBe(false);
 await page.getByRole("button",{name:"Delete recognition for Alex Jones"}).click();await page.getByRole("button",{name:"Delete post",exact:true}).click();await expect(page.getByRole("alert")).toContainText("Unable to delete");
 await page.getByRole("button",{name:"Delete post",exact:true}).click();await expect(page.getByText("Make someone’s day")).toBeVisible();
});
test("wall hides unauthorized actions and safely handles malformed tags",async({page})=>{
 await mockShell(page);await page.route("**/api/v1/feedback/wall**",route=>route.fulfill({json:{success:true,data:{data:[{...item,can_manage:false,tags:'{"bad":true}',is_anonymous:true,from_user_id:null}],total:1,page:1,totalPages:1,perPage:12}}}));
 await page.goto("/feedback/wall");await expect(page.getByRole("article")).toBeVisible();await expect(page.getByRole("button",{name:/Edit recognition|Delete recognition/})).toHaveCount(0);await expect(page.getByRole("article")).toContainText("Anonymous");await expect(page.getByRole("article")).not.toContainText("Test Admin");
});
test("wall supports search, error retry and mobile dark layout",async({page})=>{
 await mockShell(page);let failed=true;
 await page.route("**/api/v1/feedback/wall**",route=>failed?route.fulfill({status:503,json:{success:false}}):route.fulfill({json:{success:true,data:{data:[{...item,message:"Long message "+"word ".repeat(200)}],total:1,page:1,totalPages:1,perPage:12}}}));
 await page.goto("/feedback/wall");await expect(page.getByText("Unable to load the wall",{exact:true})).toBeVisible();failed=false;await page.getByRole("button",{name:/retry|try again/i}).click();await expect(page.getByRole("article")).toBeVisible();
 await page.getByLabel("Search messages or tags…").fill("teamwork");await page.getByRole("button",{name:"Search",exact:true}).click();await expect(page).toHaveURL(/search=teamwork/);
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.classList.add("dark"));await expect(page.getByRole("article")).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.screenshot({path:"test-results/kudos-mobile-dark.png",fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.evaluate(()=>document.documentElement.classList.remove("dark"));await page.screenshot({path:"test-results/kudos-desktop.png",fullPage:true});
 await expect(page.getByRole("link",{name:"Give Kudos"})).toHaveAttribute("href","/feedback/give?returnTo=wall");
});

test("giving kudos returns to the wall and displays the created post",async({page})=>{
 await mockShell(page);let created=false;
 await page.route("**/api/v1/users",route=>route.fulfill({json:{success:true,data:[{id:8,full_name:"Alex Jones",email:"alex@example.test"}]}}));
 await page.route("**/api/v1/feedback**",async route=>{
   if(route.request().method()==="POST") {expect(route.request().postDataJSON()).toMatchObject({to_user_id:8,message:"Thank you Alex",type:"kudos",visibility:"public"});created=true;return route.fulfill({json:{success:true,data:item}});}
   return route.fulfill({json:{success:true,data:{data:created?[{...item,message:"Thank you Alex"}]:[],total:created?1:0,page:1,totalPages:created?1:0,perPage:12}}});
 });
 await page.goto("/feedback/wall");await page.getByRole("link",{name:"Give Kudos"}).click();await page.getByLabel("Recipient").selectOption("8");await page.getByLabel("Message",{exact:true}).fill("Thank you Alex");await page.getByRole("button",{name:"Send Feedback",exact:true}).click();await expect(page).toHaveURL(/\/feedback\/wall$/);await expect(page.getByText("Thank you Alex",{exact:true})).toBeVisible();
});

test("deleting the last post on page two recovers the first page",async({page})=>{
 await mockShell(page);let total=13;
 await page.route("**/api/v1/feedback/**",route=>{
  if(route.request().method()==="DELETE"){total--;return route.fulfill({json:{success:true,data:{deleted:true}}});}
  const n=Number(new URL(route.request().url()).searchParams.get("page")||1);
  return route.fulfill({json:{success:true,data:{data:n===2 && total===12?[]:[item],total,page:n,perPage:12,totalPages:Math.ceil(total/12)}}});
 });
 await page.goto("/feedback/wall?page=2");await page.getByRole("button",{name:"Delete recognition for Alex Jones"}).click();await page.getByRole("button",{name:"Delete post",exact:true}).click();await expect(page).toHaveURL(/page=1/);await expect(page.getByRole("article")).toBeVisible();
});
